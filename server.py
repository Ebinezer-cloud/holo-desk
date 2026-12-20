"""HoloDesk local server. Listens on 127.0.0.1 only; every API call needs a per-run token."""
import json, mimetypes, os, platform, secrets, shutil, subprocess, sys, threading, time, webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse

try:
    import psutil
except Exception:
    psutil = None
try:
    import pyautogui
    pyautogui.PAUSE = 0
except Exception:  # not installed, or no display
    pyautogui = None

PORT = int(os.environ.get("HOLODESK_PORT", 8765))
TOKEN = secrets.token_urlsafe(24)
OS = platform.system()
HOME = Path.home()
WEB = Path(__file__).resolve().parent / "web"
TRASH = HOME / ".holodesk_trash"
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".js")

def P(p):
    return Path(os.path.expanduser(p or "~")).resolve()

def open_path(p):
    if OS == "Windows":
        os.startfile(p)
    else:
        subprocess.Popen(["open" if OS == "Darwin" else "xdg-open", str(p)])

def find_apps():
    apps = {}
    if OS == "Windows":
        for base in (os.environ.get("ProgramData"), os.environ.get("APPDATA")):
            if base:
                for f in Path(base, "Microsoft/Windows/Start Menu/Programs").rglob("*.lnk"):
                    apps[f.stem] = str(f)
    elif OS == "Darwin":
        for base in ("/Applications", "/System/Applications", str(HOME / "Applications")):
            for pattern in ("*.app", "*/*.app"):
                for f in Path(base).glob(pattern):
                    apps[f.stem] = str(f)
    else:
        for base in ("/usr/share/applications", str(HOME / ".local/share/applications")):
            for f in Path(base).glob("*.desktop"):
                text = f.read_text(errors="ignore")
                if "NoDisplay=true" in text:
                    continue
                name = next((l[5:] for l in text.splitlines() if l.startswith("Name=")), f.stem)
                apps[name] = str(f)
    return apps

def a_info(d):
    return {"os": OS, "home": str(HOME), "mouse": pyautogui is not None, "stats": psutil is not None}

def a_list(d):
    path = P(d.get("path"))
    items = []
    for e in os.scandir(path):
        try:
            st, isdir = e.stat(), e.is_dir()
        except OSError:
            continue
        items.append({"name": e.name, "path": e.path, "dir": isdir, "size": st.st_size})
    items.sort(key=lambda i: (not i["dir"], i["name"].lower()))
    drives = []
    if OS == "Windows":
        drives = [f"{c}:\\" for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" if os.path.exists(f"{c}:\\")]
    return {"path": str(path), "parent": str(path.parent), "items": items, "drives": drives}

def a_read(d):
    path = P(d["path"])
    if path.stat().st_size > 1_000_000:
        raise ValueError("File is over 1 MB. Use Open instead.")
    try:
        return {"text": path.read_bytes().decode("utf-8")}
    except UnicodeDecodeError:
        raise ValueError("Not a text file. Use Open instead.")

def a_write(d):
    P(d["path"]).write_bytes(d["text"].encode("utf-8"))
    return {}

def a_mkdir(d):
    P(d["path"]).mkdir()
    return {}

def a_rename(d):
    src = P(d["path"])
    dst = src.with_name(d["name"])
    if dst.exists():
        raise ValueError("That name already exists.")
    src.rename(dst)
    return {}

def a_trash(d):
    src = Path(os.path.abspath(os.path.expanduser(d["path"])))  # a link is moved, not its target
    if src == HOME or src in HOME.parents:
        raise ValueError("Refusing to remove your home folder or anything above it.")
    TRASH.mkdir(exist_ok=True)
    shutil.move(str(src), str(TRASH / f"{time.time_ns()}_{src.name}"))
    return {"trash": str(TRASH)}

def a_open(d):
    open_path(P(d["path"]))
    return {}

def a_apps(d):
    return {"apps": sorted(find_apps(), key=str.lower)}

def a_launch(d):
    path = find_apps()[d["name"]]
    if OS == "Linux":
        subprocess.Popen(["gio", "launch", path])
    else:
        open_path(path)
    return {}

def a_run(d):
    cwd = P(d.get("cwd"))
    cmd = d["cmd"].strip()
    if cmd == "cd" or cmd.startswith("cd "):
        new = (cwd / os.path.expanduser(cmd[2:].strip().strip('"') or "~")).resolve()
        if not new.is_dir():
            raise ValueError("No such folder")
        return {"out": "", "cwd": str(new)}
    try:
        r = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True,
                           errors="replace", timeout=60, stdin=subprocess.DEVNULL)
        out = r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        out = "Stopped: command ran longer than 60 seconds."
    return {"out": out[-20000:], "cwd": str(cwd)}

def a_stats(d):
    if not psutil:
        return {"available": False}
    mem, disk = psutil.virtual_memory(), psutil.disk_usage(str(HOME))
    batt = psutil.sensors_battery() if hasattr(psutil, "sensors_battery") else None
    procs = []
    for p in psutil.process_iter(["pid", "name", "memory_percent"]):
        procs.append(p.info)
    procs.sort(key=lambda p: p["memory_percent"] or 0, reverse=True)
    return {"available": True, "cpu": psutil.cpu_percent(), "ram": mem.percent, "disk": disk.percent,
            "battery": batt.percent if batt else None, "procs": procs[:12]}

def a_kill(d):
    if not psutil:
        raise ValueError("psutil is not installed")
    if int(d["pid"]) in (0, 1, 4, os.getpid()):
        raise ValueError("Protected process")
    psutil.Process(int(d["pid"])).terminate()
    return {}

def a_input(d):
    """Real mouse and keyboard control."""
    if not pyautogui:
        raise ValueError("Mouse control unavailable. Run: pip install pyautogui")
    t = d["type"]
    if t in ("move", "down"):
        w, h = pyautogui.size()
        x = min(max(float(d["x"]), 0), 1) * (w - 1)
        y = min(max(float(d["y"]), 0), 1) * (h - 1)
        pyautogui.moveTo(int(x), int(y))
    if t == "down":
        pyautogui.mouseDown()
    elif t == "up":
        pyautogui.mouseUp()
    elif t == "scroll":
        pyautogui.scroll(int(d["dy"]))
    elif t == "type":
        pyautogui.write(d["text"], interval=0.01)
    elif t == "key":
        if d["key"] not in ("enter", "esc", "tab", "backspace", "space", "volumeup",
                            "volumedown", "volumemute", "playpause", "nexttrack", "prevtrack"):
            raise ValueError("Key not allowed")
        pyautogui.press(d["key"])
    return {}

ACTIONS = {n[2:]: f for n, f in globals().items() if n.startswith("a_")}

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(WEB), **k)

    def log_message(self, *a):
        pass

    def local(self):  # blocks DNS-rebinding from other websites
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.local():
            return self.send_error(403)
        super().do_GET()

    def do_POST(self):
        token = self.headers.get("X-Token", "")
        if not self.local() or not secrets.compare_digest(token.encode(), TOKEN.encode()):
            return self.send_json(403, {"error": "Not authorised. Use the link printed by server.py."})
        action = ACTIONS.get(urlparse(self.path).path.removeprefix("/api/"))
        if not action:
            return self.send_json(404, {"error": "Unknown action"})
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            self.send_json(200, action(data))
        except Exception as e:
            self.send_json(400, {"error": str(e)})

if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://127.0.0.1:{PORT}/#{TOKEN}"
    print(f"\n  HoloDesk is running. Open in Chrome or Edge:\n  {url}\n\n  Ctrl+C to stop.\n", flush=True)
    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, webbrowser.open, [url]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

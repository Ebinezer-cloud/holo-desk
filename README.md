# HoloDesk – Gesture-Controlled Desktop Workspace

HoloDesk is a desktop workspace that lets you interact with your computer using **hand gestures and voice commands**. It combines a browser-based interface with a lightweight Python server to provide gesture navigation, desktop utilities, file management, and system controls.

## ✨ Features

- **Hand Gesture Control**
  - Real-time hand tracking using MediaPipe Hands.
  - Index finger to move the on-screen cursor.
  - Thumb and index finger pinch to click and drag.
  - Two-finger gesture to scroll.
  - Open palm to open the Apps panel.
  - Closed fist to minimise a window or disable real mouse control.

- **Voice Assistant**
  - Voice commands using the browser's Speech Recognition API.
  - Open Files, Apps, Terminal, System, Notes, Media, and Help panels.
  - Launch installed applications by voice.
  - Click interface elements using voice commands.
  - Search the web and control basic media functions.
  - Dictate text and execute supported keyboard commands.

- **Desktop Workspace**
  - Interactive desktop with movable windows.
  - Minimise and close panels.
  - Dock for quick access to built-in tools.
  - Live digital clock.

- **File Manager**
  - Browse folders and drives.
  - Open files and folders.
  - Create folders.
  - Rename files and folders.
  - Move selected items into HoloDesk's own trash folder.

- **System Monitor**
  - CPU usage monitoring.
  - RAM and disk usage.
  - Battery information when available.
  - View processes using memory.
  - End selected processes.

- **Terminal**
  - Execute commands through the local Python server.
  - Navigate between directories.
  - View command output.

- **Notes Editor**
  - Create and edit text content.
  - Save notes to a selected file path.
  - Use voice dictation to enter text.

- **Media Controls**
  - Volume up and down.
  - Mute and unmute.
  - Play or pause media.
  - Previous and next track.

- **Additional Controls**
  - Optional real mouse and keyboard control.
  - Hover-click using a 1.2-second cursor dwell.
  - Adjustable camera tracking through the interface.
  - Local browser-based hand tracking.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Desktop interface and styling |
| JavaScript | Interface and gesture logic |
| MediaPipe Hands | Hand tracking and landmarks |
| Python | Local desktop server |
| HTTP Server | Browser-to-desktop communication |
| PyAutoGUI | Optional real mouse and keyboard control |
| psutil | System monitoring |
| Web Speech API | Voice recognition |

## 📁 Project Structure

```text
HoloDesk/
│
├── web/
│   ├── index.html
│   ├── app.js
│   ├── gestures.js
│   ├── style.css
│   └── vendor/
│       └── MediaPipe model and runtime files
│
├── requirements.txt
├── server.py
├── start-windows.bat
├── start-mac-linux.sh
└── README.md
```

## ⚙️ Requirements

- Python 3.9 or newer.
- Webcam.
- Google Chrome or Microsoft Edge.
- Microphone for voice commands.
- Windows, macOS, or Linux.
- Internet access for browser-based voice recognition.

Optional Python packages:
- `psutil` – system monitoring.
- `pyautogui` – real mouse and keyboard control.

## 🚀 Installation and Setup

### Windows

1. Download or clone this repository.
2. Extract the project folder.
3. Install Python 3.9 or newer.
4. Double-click `start-windows.bat`.
5. Wait for the required Python packages to install.
6. Open the URL printed in the terminal if the browser does not open automatically.
7. Allow webcam and microphone permissions when prompted.

### macOS / Linux

Open a terminal inside the project folder and run:

```bash
sh start-mac-linux.sh
```

## 🎮 How to Use

1. Start HoloDesk using the appropriate launcher.
2. Open the application in Chrome or Edge.
3. Click **Start hand tracking** and allow camera access.
4. Show your hand to the webcam.
5. Use the supported gestures to navigate the workspace.
6. Click **Start voice** and allow microphone access to use voice commands.
7. Enable **Real mouse** only when you want gestures to control the actual computer pointer.

## 🔐 Security and Privacy

- The local server listens on `127.0.0.1`.
- API requests require a randomly generated token for each run.
- Hand tracking runs locally in the browser; webcam video is not sent to the Python server.
- Browser-based voice recognition uses the browser's speech service and may send audio to its provider.
- HoloDesk can access, modify, and run commands with the permissions of the current operating-system user.
- Do not share the private URL printed by the server or expose the server port to a network.
- Use real mouse and terminal features carefully.

## ⚠️ Limitations

- Hand tracking supports one hand at a time.
- Voice recognition availability depends on the browser and its speech service.
- Real mouse control requires PyAutoGUI and appropriate operating-system permissions.
- System monitoring requires psutil.
- Protected system files and administrator-only operations are not automatically accessible.

## 👨‍💻 Author

**Ebinezer Jeba Samuel**

- GitHub: https://github.com/Ebinezer-cloud
- LinkedIn: https://www.linkedin.com/in/ebinezer-n-ab8b61392/
- LeetCode: https://leetcode.com/u/6UPtksX3aM/

---

⭐ If you find HoloDesk interesting, consider giving the repository a star!

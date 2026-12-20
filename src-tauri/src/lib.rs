use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::{Manager, RunEvent};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

struct BridgeProcess(Mutex<Option<Child>>);

fn locate_bridge_script() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("resources").join("bridge.cjs"));
            candidates.push(dir.join("bridge.cjs"));
            candidates.push(dir.join("dist-mcp").join("bridge").join("server.js"));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("src-tauri").join("resources").join("bridge.cjs"));
        candidates.push(cwd.join("dist-mcp").join("bridge-bundle.cjs"));
        candidates.push(cwd.join("dist-mcp").join("bridge").join("server.js"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("dist-mcp").join("bridge-bundle.cjs"));
            candidates.push(parent.join("dist-mcp").join("bridge").join("server.js"));
        }
    }
    candidates.into_iter().find(|p| p.exists())
}

fn spawn_local_bridge() -> Option<Child> {
    let script = locate_bridge_script()?;
    let mut cmd = Command::new("node");
    cmd.arg(&script);
    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn().ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let child = spawn_local_bridge();
            app.manage(BridgeProcess(Mutex::new(child)));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building AntiSlop Docs");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<BridgeProcess>() {
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                    }
                }
            }
        }
    });
}

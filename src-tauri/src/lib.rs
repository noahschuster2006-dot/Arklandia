// The desktop shell (GAME_DESIGN §42.1): one window that loads the built game (dist/). Saves, settings and the
// Songbook's favourites live in the window's own storage, which persists between runs.
// On Windows the installer offers the desktop shortcut; on Linux the app makes one itself the first time it runs.

#[cfg(target_os = "linux")]
fn linux_desktop_shortcut() {
    use std::{env, fs, os::unix::fs::PermissionsExt, path::PathBuf};
    let Some(home) = env::var_os("HOME").map(PathBuf::from) else { return };
    let data = home.join(".local/share/arklandia");
    let marker = data.join("shortcut-made");
    if marker.exists() {
        return;
    }
    // an AppImage is run through its own path; an installed package through its binary
    let exec = env::var("APPIMAGE").ok().or_else(|| env::current_exe().ok().map(|p| p.display().to_string()));
    let Some(exec) = exec else { return };
    let icon = data.join("arklandia.png");
    let _ = fs::create_dir_all(&data);
    let _ = fs::write(&icon, include_bytes!("../icons/128x128@2x.png"));
    let entry = format!(
        "[Desktop Entry]\nType=Application\nName=Arklandia\nComment=A living fantasy world you watch over as its god\nExec=\"{exec}\"\nIcon={}\nTerminal=false\nCategories=Game;Simulation;\nStartupWMClass=arklandia\n",
        icon.display()
    );
    // the desktop (its name can be localised: ask xdg-user-dirs, else ~/Desktop) and the app menu
    let desktop = std::process::Command::new("xdg-user-dir")
        .arg("DESKTOP")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| PathBuf::from(s.trim()))
        .filter(|p| p.is_dir() && p != &home)
        .unwrap_or_else(|| home.join("Desktop"));
    let menu = home.join(".local/share/applications");
    let _ = fs::create_dir_all(&menu);
    for dir in [desktop, menu] {
        if !dir.is_dir() {
            continue;
        }
        let file = dir.join("arklandia.desktop");
        if fs::write(&file, &entry).is_ok() {
            let _ = fs::set_permissions(&file, fs::Permissions::from_mode(0o755));
        }
    }
    let _ = fs::write(&marker, b"1");
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    linux_desktop_shortcut();
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Arklandia");
}

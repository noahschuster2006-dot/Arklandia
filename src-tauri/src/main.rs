// Arklandia, the desktop app (GAME_DESIGN §42.1): the same game as the web build, in its own window.
// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    arklandia_lib::run()
}

//! "Start with Windows": a value in the current user's Run key. The uninstaller removes it.
use anyhow::Result;
use std::io::ErrorKind;
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
// Task Manager records "disabled" here, which would override the Run value.
const APPROVED: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
const NAME: &str = "SConfig";

pub fn enabled() -> bool {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(RUN)
        .and_then(|k| k.get_value::<String, _>(NAME))
        .is_ok()
}

pub fn set(on: bool) -> Result<()> {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let (run, _) = user.create_subkey(RUN)?;
    let result = if on {
        let mut command = format!("\"{}\" --tray", std::env::current_exe()?.display());
        if std::env::args_os().any(|a| a == "--portable") {
            command.push_str(" --portable");
        }
        if let Ok((approved, _)) = user.create_subkey(APPROVED) {
            let _ = approved.delete_value(NAME);
        }
        run.set_value(NAME, &command)
    } else {
        run.delete_value(NAME)
    };
    match result {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

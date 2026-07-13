//! Multi-window manager (mirrors the `window.rs` IPC surface). Creates/list/close/
//! focus secondary Tauri windows routed to frontend routes. Falls back to in-tab
//! navigation on Android (no multi-window support).

use crate::error::AppError;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, WebviewWindow};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowInfo {
    pub label: String,
    pub title: String,
    pub url: String,
}

pub struct WindowManager {
    app: AppHandle,
}

impl WindowManager {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }

    pub fn create(
        &self,
        label: &str,
        title: &str,
        route: &str,
        width: Option<u32>,
        height: Option<u32>,
    ) -> Result<WindowInfo, AppError> {
        // On Android, multi-window is unsupported — open in the main webview.
        #[cfg(target_os = "android")]
        {
            let _ = (label, title, width, height);
            if let Some(w) = self.app.get_webview_window("main") {
                let _ = w.eval(&format!("window.location.hash = '#{}'", route));
            }
            return Ok(WindowInfo {
                label: label.to_string(),
                title: title.to_string(),
                url: route.to_string(),
            });
        }
        #[cfg(not(target_os = "android"))]
        {
            if self.app.get_webview_window(label).is_some() {
                return Ok(WindowInfo {
                    label: label.to_string(),
                    title: title.to_string(),
                    url: route.to_string(),
                });
            }
            let url = format!("{}#{}", "http://localhost:1420", route);
            let _win: WebviewWindow = tauri::WebviewWindowBuilder::new(
                &self.app,
                label,
                tauri::WebviewUrl::External(url.parse().unwrap()),
            )
            .title(title)
            .inner_size(width.unwrap_or(800) as f64, height.unwrap_or(600) as f64)
            .build()
            .map_err(|e| AppError::Internal(e.to_string()))?;
            Ok(WindowInfo {
                label: label.to_string(),
                title: title.to_string(),
                url: route.to_string(),
            })
        }
    }

    pub fn close(&self, label: &str) -> Result<(), AppError> {
        if let Some(w) = self.app.get_webview_window(label) {
            w.close().map_err(|e| AppError::Internal(e.to_string()))?;
        }
        Ok(())
    }

    pub fn focus(&self, label: &str) -> Result<(), AppError> {
        if let Some(w) = self.app.get_webview_window(label) {
            w.set_focus().map_err(|e| AppError::Internal(e.to_string()))?;
        }
        Ok(())
    }

    pub fn list(&self) -> Vec<WindowInfo> {
        self.app
            .webview_windows()
            .values()
            .map(|w| {
                let url = w.url().map(|u| u.to_string()).unwrap_or_default();
                WindowInfo {
                    label: w.label().to_string(),
                    title: w.title().unwrap_or_else(|_| "Master".to_string()),
                    url,
                }
            })
            .collect()
    }
}

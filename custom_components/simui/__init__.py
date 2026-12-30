"""simUI — a modern React dashboard panel for Home Assistant.

This integration serves the bundled frontend and registers it as a custom
sidebar panel, so it appears in the web UI and every Companion app with no
manual file copy, YAML, or token (it inherits the user's HA auth).
"""
from __future__ import annotations

import hashlib
from pathlib import Path

from homeassistant.components import panel_custom
from homeassistant.components.frontend import async_remove_panel
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

DOMAIN = "simui"
PANEL_NAME = "simui-panel"          # must match the custom element tag
PANEL_URL_PATH = "simui"            # → /simui in the sidebar
FRONTEND = Path(__file__).parent / "frontend"
ENTRY = "simui-panel.js"


def _fingerprint() -> str:
    """Name this build. The entry file names every other file by its own hash."""
    return hashlib.sha256((FRONTEND / ENTRY).read_bytes()).hexdigest()[:12]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the frontend and register the panel."""
    # The build is part of the path, so phones may keep the files for good and still
    # get the new ones right after an update.
    url = f"/simui_assets/{await hass.async_add_executor_job(_fingerprint)}"
    served = hass.data.setdefault(DOMAIN, set())
    if url not in served:  # a path can be registered only once until Home Assistant restarts
        await hass.http.async_register_static_paths(
            [StaticPathConfig(url, str(FRONTEND), True)]
        )
        served.add(url)

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_NAME,
        frontend_url_path=PANEL_URL_PATH,
        module_url=f"{url}/{ENTRY}",
        sidebar_title="simUI",
        sidebar_icon="mdi:view-dashboard-variant",
        require_admin=False,
        config={},
        embed_iframe=False,
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the panel when the integration is unloaded."""
    async_remove_panel(hass, PANEL_URL_PATH)
    return True

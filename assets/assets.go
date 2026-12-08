package assets

import _ "embed"

//go:generate python3 generate.py

//go:embed tray-mac.png
var MacTray []byte

//go:embed tray-win.png
var WindowsTray []byte

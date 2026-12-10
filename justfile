set shell := ["bash", "-euo", "pipefail", "-c"]
set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command"]

mygo_version := "v0.11.1"

gopath := `go env GOPATH`
gobin_raw := `go env GOBIN`
gobin_unix := if gobin_raw != "" { gobin_raw } else { gopath + "/bin" }
gobin := if os_family() == "windows" { replace(gobin_unix, "/", "\\") } else { gobin_unix }

mygo := if os_family() == "windows" {
    gobin + "\\mygo.exe"
} else if path_exists(gobin + "/mygo") == "true" {
    gobin + "/mygo"
} else if path_exists(gopath + "/bin/mygo") == "true" {
    gopath + "/bin/mygo"
} else {
    `command -v mygo 2>/dev/null || { b="$(go env GOBIN)"; printf '%s/mygo' "${b:-$(go env GOPATH)/bin}"; }`
}

export PATH := if os_family() == "windows" {
    gobin + ";" + env("PATH")
} else {
    gobin + ":" + gopath + "/bin:" + env("PATH")
}

run_mygo := if os_family() == "windows" {
    "$env:CGO_ENABLED='0'; & '" + mygo + "'"
} else {
    "CGO_ENABLED=0 \"" + mygo + "\""
}

# Show available recipes
help:
    @just --list --unsorted

# Install MyGo CLI and Go/frontend dependencies
[windows]
setup:
    @if (-not (Test-Path '{{mygo}}')) { Write-Host 'Installing mygo {{mygo_version}}...'; go install 'github.com/egoist/mygo/cmd/mygo@{{mygo_version}}'; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
    go mod download
    npm --prefix frontend ci

# Install MyGo CLI and Go/frontend dependencies
[unix]
setup:
    @if [ ! -x "{{mygo}}" ]; then echo "Installing mygo {{mygo_version}}..."; go install "github.com/egoist/mygo/cmd/mygo@{{mygo_version}}"; fi
    go mod download
    npm --prefix frontend ci

# Start desktop tray app in dev mode (MyGo + Vite HMR)
dev:
    {{run_mygo}} dev

# Start standalone browser UI preview (http://127.0.0.1:5173)
web:
    npm --prefix frontend run dev "--" --host 127.0.0.1 --port 5173 --strictPort

# Build and launch Sip directly
[windows]
run: build
    Start-Process -FilePath 'build\windows-amd64\Sip.exe'

# Build and launch Sip directly
[macos]
run: build
    open build/darwin-arm64/Sip.app

# Regenerate Ent client and MyGo TypeScript bindings
generate:
    go generate ./ent
    {{run_mygo}} generate

# Run Go race tests and go vet
test:
    go test -v -race ./internal/...
    go vet ./...

# Typecheck and build frontend production bundle
build-web:
    npm --prefix frontend run build

# Build desktop app for current OS (0 CGO)
[windows]
build:
    {{run_mygo}} build -platform windows/amd64 -skip-installer

# Build desktop app for current OS (0 CGO)
[macos]
build:
    {{run_mygo}} build -platform darwin/arm64 -skip-dmg

# Remove build artifacts and frontend dist
[windows]
clean:
    @if (Test-Path 'build') { Remove-Item -Recurse -Force 'build' }
    @if (Test-Path 'frontend\dist') { Remove-Item -Recurse -Force 'frontend\dist' }

# Remove build artifacts and frontend dist
[unix]
clean:
    rm -rf build frontend/dist

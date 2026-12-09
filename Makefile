.DEFAULT_GOAL := help

MYGO_VERSION := v0.11.1

ifeq ($(OS),Windows_NT)
SHELL := cmd.exe
GOPATH := $(subst /,\,$(shell go env GOPATH))
GOBIN := $(subst /,\,$(shell go env GOBIN))
ifeq ($(GOBIN),)
GOBIN := $(GOPATH)\bin
endif
MYGO := $(GOBIN)\mygo.exe
export PATH := $(GOBIN);$(PATH)
NO_CGO := set CGO_ENABLED=0&&
RUN_DEP := build-win
else
SHELL := /bin/bash
GOPATH := $(shell go env GOPATH)
GOBIN := $(shell go env GOBIN)
ifeq ($(GOBIN),)
GOBIN := $(GOPATH)/bin
endif
NODE_BIN := $(patsubst %/,%,$(dir $(shell command -v npm)))
MYGO := $(firstword $(wildcard $(GOBIN)/mygo $(GOPATH)/bin/mygo) $(shell command -v mygo 2>/dev/null) $(GOBIN)/mygo)
export PATH := $(GOBIN):$(GOPATH)/bin:$(NODE_BIN):$(PATH)
NO_CGO := CGO_ENABLED=0
RUN_DEP := build-mac
endif

.PHONY: help setup dev web run generate test build-web build build-mac build-win clean

help: ## Show available targets
ifeq ($(OS),Windows_NT)
	@powershell -NoProfile -Command "Select-String -Path '$(MAKEFILE_LIST)' -Pattern '^([a-zA-Z0-9_-]+):.*## (.*)$$' | ForEach-Object { $$m = $$_.Matches[0].Groups; Write-Host ('  {0,-12} {1}' -f $$m[1].Value, $$m[2].Value) }"
else
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)
endif

setup: ## Install MyGo CLI and Go/frontend dependencies
ifeq ($(OS),Windows_NT)
	@if not exist "$(MYGO)" (echo Installing mygo $(MYGO_VERSION)... && go install github.com/egoist/mygo/cmd/mygo@$(MYGO_VERSION))
else
	@if [ ! -x "$(MYGO)" ]; then \
		echo "Installing mygo $(MYGO_VERSION)..."; \
		go install github.com/egoist/mygo/cmd/mygo@$(MYGO_VERSION); \
	fi
endif
	go mod download
	npm --prefix frontend ci

dev: ## Start desktop tray app in dev mode (MyGo + Vite HMR)
	$(NO_CGO) "$(MYGO)" dev

web: ## Start standalone browser UI preview (http://127.0.0.1:5173)
	npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort

run: $(RUN_DEP) ## Build and launch Sip directly
ifeq ($(OS),Windows_NT)
	start "" build\windows-amd64\Sip.exe
else
	open build/darwin-arm64/Sip.app
endif

generate: ## Regenerate Ent client and MyGo TypeScript bindings
	go generate ./ent
	$(NO_CGO) "$(MYGO)" generate

test: ## Run Go race tests and go vet
	go test -v -race ./internal/...
	go vet ./...

build-web: ## Typecheck and build frontend production bundle
	npm --prefix frontend run build

build: ## Cross-build macOS (arm64) and Windows (amd64) apps (0 CGO)
	$(NO_CGO) "$(MYGO)" build -platform darwin/arm64,windows/amd64 -skip-dmg -skip-installer

build-mac: ## Build macOS (arm64) Sip.app
	$(NO_CGO) "$(MYGO)" build -platform darwin/arm64 -skip-dmg

build-win: ## Cross-build Windows (amd64) Sip.exe (0 CGO)
	$(NO_CGO) "$(MYGO)" build -platform windows/amd64 -skip-installer

clean: ## Remove build artifacts and frontend dist
ifeq ($(OS),Windows_NT)
	@if exist build rmdir /s /q build
	@if exist frontend\dist rmdir /s /q frontend\dist
else
	rm -rf build frontend/dist
endif

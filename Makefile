.DEFAULT_GOAL := help

SHELL := /bin/bash
GOPATH := $(shell go env GOPATH)
GOBIN := $(GOPATH)/bin
NODE_BIN := $(patsubst %/,%,$(dir $(shell command -v npm)))
MYGO := $(GOBIN)/mygo
MYGO_VERSION := v0.11.1

export PATH := $(GOBIN):$(NODE_BIN):$(PATH)

.PHONY: help setup dev web run generate test build-web build build-mac build-win clean

help: ## Show available targets
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

setup: ## Install MyGo CLI and Go/frontend dependencies
	@if [ ! -x "$(MYGO)" ]; then \
		echo "Installing mygo $(MYGO_VERSION)..."; \
		go install github.com/egoist/mygo/cmd/mygo@$(MYGO_VERSION); \
	fi
	go mod download
	npm --prefix frontend ci

dev: ## Start desktop tray app in dev mode (MyGo + Vite HMR)
	CGO_ENABLED=0 mygo dev

web: ## Start standalone browser UI preview (http://127.0.0.1:5173)
	npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort

run: build-mac ## Build and launch macOS Sip.app directly
	open build/darwin-arm64/Sip.app

generate: ## Regenerate Ent client and MyGo TypeScript bindings
	go generate ./ent
	CGO_ENABLED=0 mygo generate

test: ## Run Go race tests and go vet
	go test -v -race ./internal/...
	go vet ./...

build-web: ## Typecheck and build frontend production bundle
	npm --prefix frontend run build

build: ## Cross-build macOS (arm64) and Windows (amd64) apps (0 CGO)
	CGO_ENABLED=0 mygo build -platform darwin/arm64,windows/amd64 -skip-dmg -skip-installer

build-mac: ## Build macOS (arm64) Sip.app
	CGO_ENABLED=0 mygo build -platform darwin/arm64 -skip-dmg

build-win: ## Cross-build Windows (amd64) Sip.exe (0 CGO)
	CGO_ENABLED=0 mygo build -platform windows/amd64 -skip-installer

clean: ## Remove build artifacts and frontend dist
	rm -rf build frontend/dist

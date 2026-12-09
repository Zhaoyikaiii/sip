//go:build darwin

package updater

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func TestMacOSBundleStagingSwapOnProcessExit(t *testing.T) {
	tmp := t.TempDir()
	targetApp := filepath.Join(tmp, "Sip.app")
	if err := os.MkdirAll(filepath.Join(targetApp, "Contents", "MacOS"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(targetApp, "Contents", "MacOS", "Sip"), []byte("old-app"), 0o755); err != nil {
		t.Fatal(err)
	}

	// Build a valid macOS .app zip using ditto (just like release.yml).
	stageSrc := filepath.Join(tmp, "src")
	newApp := filepath.Join(stageSrc, "Sip.app")
	if err := os.MkdirAll(filepath.Join(newApp, "Contents", "MacOS"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(newApp, "Contents", "MacOS", "Sip"), []byte("new-app-v1.2.0"), 0o755); err != nil {
		t.Fatal(err)
	}
	zipPath := filepath.Join(tmp, "Sip-1.2.0-macOS-arm64.zip")
	if out, err := exec.Command("/usr/bin/ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", newApp, zipPath).CombinedOutput(); err != nil {
		t.Fatalf("ditto pack failed: %v (%s)", err, string(out))
	}

	// Spawn a short-lived dummy process representing the running app PID.
	dummy := exec.Command("/bin/sleep", "0.4")
	if err := dummy.Start(); err != nil {
		t.Fatal(err)
	}
	workDir, err := os.MkdirTemp(tmp, ".Sip.app.update-")
	if err != nil {
		t.Fatal(err)
	}

	staged, keepWork, err := installPlatformPackage(zipPath, workDir, targetApp, dummy.Process.Pid)
	if err != nil {
		_ = dummy.Process.Kill()
		t.Fatalf("installPlatformPackage failed: %v", err)
	}
	if !keepWork || staged == nil {
		t.Fatal("expected macOS install to stage workDir until process exit")
	}

	// Wait for dummy process to exit, then wait for helper to finish swapping.
	_ = dummy.Wait()
	done := make(chan error, 1)
	go func() { done <- staged.helper.Wait() }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("macOS helper script exited with error: %v", err)
		}
	case <-time.After(5 * time.Second):
		_ = staged.helper.Process.Kill()
		t.Fatal("timed out waiting for macOS update helper")
	}

	got, err := os.ReadFile(filepath.Join(targetApp, "Contents", "MacOS", "Sip"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "new-app-v1.2.0" {
		t.Fatalf("swapped bundle binary = %q, want new-app-v1.2.0", string(got))
	}
	if _, err := os.Stat(workDir); !os.IsNotExist(err) {
		t.Fatal("expected staged workDir to be cleaned up after swap")
	}
}

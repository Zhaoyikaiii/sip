package updater

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"
)

func TestNormalizeAndCompareVersions(t *testing.T) {
	valid := []struct {
		in      string
		wantTag string
		wantVer string
	}{
		{"v1.2.0", "v1.2.0", "1.2.0"},
		{"1.2.0", "v1.2.0", "1.2.0"},
		{" v1.2.3-beta.1 ", "v1.2.3-beta.1", "1.2.3-beta.1"},
		{"2.0.0-rc.10+build.5", "v2.0.0-rc.10+build.5", "2.0.0-rc.10+build.5"},
	}
	for _, tc := range valid {
		tag, ver, err := NormalizeTag(tc.in)
		if err != nil {
			t.Fatalf("NormalizeTag(%q) unexpected error: %v", tc.in, err)
		}
		if tag != tc.wantTag || ver != tc.wantVer {
			t.Fatalf("NormalizeTag(%q) = (%q, %q), want (%q, %q)", tc.in, tag, ver, tc.wantTag, tc.wantVer)
		}
	}

	invalid := []string{"", "v", "vv1.0.0", "1.2", "v1.2.3.4", "../v1.2.0", "v1.2.0/evil", "v01.2.0", "v1.2.0?x=1"}
	for _, raw := range invalid {
		if _, _, err := NormalizeTag(raw); err == nil {
			t.Fatalf("NormalizeTag(%q) succeeded, want error", raw)
		}
	}

	if CompareVersion("1.2.0", "1.1.0") <= 0 {
		t.Fatal("expected 1.2.0 > 1.1.0")
	}
	if CompareVersion("1.10.0", "1.2.0") <= 0 {
		t.Fatal("expected 1.10.0 > 1.2.0")
	}
	if CompareVersion("1.2.0", "1.2.0-beta.10") <= 0 {
		t.Fatal("expected release 1.2.0 > prerelease 1.2.0-beta.10")
	}
	if CompareVersion("1.2.0-beta.10", "1.2.0-beta.2") <= 0 {
		t.Fatal("expected 1.2.0-beta.10 > 1.2.0-beta.2")
	}
	if CompareVersion("v1.1.0", "1.1.0") != 0 {
		t.Fatal("expected v1.1.0 == 1.1.0")
	}
}

func TestAssetNameForPlatform(t *testing.T) {
	mac, err := AssetNameForPlatform("darwin", "arm64", "1.2.0")
	if err != nil || mac != "Sip-1.2.0-macOS-arm64.zip" {
		t.Fatalf("mac asset = (%q, %v)", mac, err)
	}
	win, err := AssetNameForPlatform("windows", "amd64", "1.2.0")
	if err != nil || win != "Sip-1.2.0-Windows-x64.zip" {
		t.Fatalf("windows asset = (%q, %v)", win, err)
	}
	if _, err := AssetNameForPlatform("linux", "amd64", "1.2.0"); err == nil {
		t.Fatal("expected unsupported platform error for linux/amd64")
	}
}

func TestCheckResolvesLatestRedirectAndAtomTags(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/owner/sip/releases/latest":
			http.Redirect(w, r, "/owner/sip/releases/tag/v1.2.0", http.StatusFound)
		case "/owner/sip/releases/tag/v1.2.0":
			w.WriteHeader(http.StatusOK)
		case "/owner/sip/releases.atom":
			w.Header().Set("Content-Type", "application/atom+xml")
			_, _ = w.Write([]byte(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1/v1.2.0</id>
    <updated>2026-12-09T10:00:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/owner/sip/releases/tag/v1.2.0"/>
    <title>Sip v1.2.0</title>
    <content type="html">&lt;p&gt;Tag-based self updater&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Small sips&lt;/li&gt;&lt;/ul&gt;</content>
  </entry>
  <entry>
    <id>tag:github.com,2008:Repository/1/v1.1.0</id>
    <updated>2026-12-08T10:00:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/owner/sip/releases/tag/v1.1.0"/>
    <title>Sip v1.1.0</title>
    <content type="html">&lt;p&gt;Previous release&lt;/p&gt;</content>
  </entry>
</feed>`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	mgr := New(Options{
		Repo:           "owner/sip",
		BaseURL:        srv.URL,
		CurrentVersion: "1.1.0",
		GOOS:           "darwin",
		GOARCH:         "arm64",
		HTTPClient:     srv.Client(),
		detectTarget:   func(string, bool) (string, string) { return "/Applications/Sip.app", "" },
	})

	st, err := mgr.Check(context.Background())
	if err != nil {
		t.Fatalf("Check failed: %v", err)
	}
	if st.Phase != "available" {
		t.Fatalf("phase = %q, want available", st.Phase)
	}
	if st.Latest == nil || st.Latest.Tag != "v1.2.0" || !st.Latest.IsNewer {
		t.Fatalf("unexpected latest release: %+v", st.Latest)
	}
	if st.Latest.AssetName != "Sip-1.2.0-macOS-arm64.zip" {
		t.Fatalf("assetName = %q", st.Latest.AssetName)
	}
	if st.Latest.Notes == "" || len(st.Latest.Changes) < 2 {
		t.Fatalf("expected parsed changes from atom feed, got notes=%q changes=%v", st.Latest.Notes, st.Latest.Changes)
	}
	if len(st.Releases) != 2 || st.Releases[0].Tag != "v1.2.0" || !st.Releases[1].IsCurrent {
		t.Fatalf("unexpected releases list: %+v", st.Releases)
	}
}

func TestCheckFallsBackToCommitChangelogWhenReleaseOnlyHasCompareLink(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/owner/sip/releases/latest":
			http.Redirect(w, r, "/owner/sip/releases/tag/v1.2.0", http.StatusFound)
		case "/owner/sip/releases/tag/v1.2.0":
			w.WriteHeader(http.StatusOK)
		case "/owner/sip/releases.atom":
			_, _ = w.Write([]byte(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1/v1.2.0</id>
    <updated>2026-12-09T10:00:00Z</updated>
    <link rel="alternate" href="https://github.com/owner/sip/releases/tag/v1.2.0"/>
    <content type="html">&lt;p&gt;&lt;strong&gt;Full Changelog&lt;/strong&gt;: &lt;a href="https://github.com/owner/sip/compare/v1.1.0...v1.2.0"&gt;v1.1.0...v1.2.0&lt;/a&gt;&lt;/p&gt;</content>
  </entry>
</feed>`))
		case "/owner/sip/commits/v1.2.0.atom":
			_, _ = w.Write([]byte(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Grit::Commit/aaa222</id>
    <title>feat: add memos and shortcut</title>
    <content type="html">&lt;pre&gt;feat: add memos and global shortcut&lt;/pre&gt;</content>
  </entry>
  <entry>
    <id>tag:github.com,2008:Grit::Commit/aaa111</id>
    <title>fix: meeting boundary silence</title>
    <content type="html">&lt;pre&gt;fix: meeting boundary silence&lt;/pre&gt;</content>
  </entry>
  <entry>
    <id>tag:github.com,2008:Grit::Commit/base000</id>
    <title>old commit in v1.1.0</title>
    <content type="html">&lt;pre&gt;old commit in v1.1.0&lt;/pre&gt;</content>
  </entry>
</feed>`))
		case "/owner/sip/commits/v1.1.0.atom":
			_, _ = w.Write([]byte(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Grit::Commit/base000</id>
    <title>old commit in v1.1.0</title>
  </entry>
</feed>`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	mgr := New(Options{
		Repo:           "owner/sip",
		BaseURL:        srv.URL,
		CurrentVersion: "1.1.0",
		GOOS:           "darwin",
		GOARCH:         "arm64",
		HTTPClient:     srv.Client(),
		detectTarget:   func(string, bool) (string, string) { return "/Applications/Sip.app", "" },
	})

	st, err := mgr.Check(context.Background())
	if err != nil {
		t.Fatalf("Check failed: %v", err)
	}
	if len(st.Latest.Changes) != 2 {
		t.Fatalf("expected 2 commit changes since v1.1.0, got %v", st.Latest.Changes)
	}
	if st.Latest.Changes[0] != "feat: add memos and global shortcut" || st.Latest.Changes[1] != "fix: meeting boundary silence" {
		t.Fatalf("unexpected commit changes: %v", st.Latest.Changes)
	}
}

func makeZipBytes(t *testing.T, files map[string][]byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range files {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatalf("zip create %s: %v", name, err)
		}
		if _, err := w.Write(content); err != nil {
			t.Fatalf("zip write %s: %v", name, err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func TestInstallSpecificTagSwapsExecutableAndTriggersRestart(t *testing.T) {
	tmp := t.TempDir()
	targetExe := filepath.Join(tmp, "Sip.exe")
	if err := os.WriteFile(targetExe, []byte("old-binary-v1.1.0"), 0o755); err != nil {
		t.Fatal(err)
	}

	zipData := makeZipBytes(t, map[string][]byte{
		"Sip.exe": []byte("new-binary-v1.2.0"),
	})
	sumLine := fmt.Sprintf("%s  Sip-1.2.0-Windows-x64.zip\n", sha256Hex(zipData))

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/owner/sip/releases/download/v1.2.0/SHA256SUMS.txt":
			_, _ = w.Write([]byte(sumLine))
		case "/owner/sip/releases/download/v1.2.0/Sip-1.2.0-Windows-x64.zip":
			w.Header().Set("Content-Length", fmt.Sprintf("%d", len(zipData)))
			_, _ = w.Write(zipData)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	var mu sync.Mutex
	var phases []string
	relaunched := false
	useQuit := false

	mgr := New(Options{
		Repo:           "owner/sip",
		BaseURL:        srv.URL,
		CurrentVersion: "1.1.0",
		GOOS:           "windows",
		GOARCH:         "amd64",
		HTTPClient:     srv.Client(),
		OnChange: func(s State) {
			mu.Lock()
			phases = append(phases, s.Phase)
			mu.Unlock()
		},
		OnRelaunch: func() { relaunched = true },
		detectTarget: func(string, bool) (string, string) {
			return targetExe, ""
		},
		installPkg: func(zipPath, workDir, target string, pid int) (*stagedInstall, bool, error) {
			if err := swapExecutable(zipPath, workDir, target, pid); err != nil {
				return nil, false, err
			}
			return &stagedInstall{}, false, nil
		},
		quitRelaunch: &useQuit,
	})

	// Accept bare version without leading "v" as well.
	st, err := mgr.InstallTag(context.Background(), "1.2.0")
	if err != nil {
		t.Fatalf("InstallTag failed: %v", err)
	}
	if st.Phase != "ready" || st.Selected == nil || st.Selected.Tag != "v1.2.0" {
		t.Fatalf("unexpected state after install: %+v", st)
	}
	got, err := os.ReadFile(targetExe)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "new-binary-v1.2.0" {
		t.Fatalf("installed binary content = %q, want new-binary-v1.2.0", string(got))
	}
	if err := mgr.Restart(); err != nil {
		t.Fatalf("Restart failed: %v", err)
	}
	if !relaunched {
		t.Fatal("expected OnRelaunch callback to fire")
	}
	if len(phases) == 0 {
		t.Fatal("expected state change notifications")
	}
}

func TestInstallRejectsChecksumMismatch(t *testing.T) {
	tmp := t.TempDir()
	targetExe := filepath.Join(tmp, "Sip.exe")
	if err := os.WriteFile(targetExe, []byte("original-binary"), 0o755); err != nil {
		t.Fatal(err)
	}

	zipData := makeZipBytes(t, map[string][]byte{"Sip.exe": []byte("tampered")})
	badSum := "0000000000000000000000000000000000000000000000000000000000000000  Sip-1.2.0-Windows-x64.zip\n"

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/owner/sip/releases/download/v1.2.0/SHA256SUMS.txt":
			_, _ = w.Write([]byte(badSum))
		case "/owner/sip/releases/download/v1.2.0/Sip-1.2.0-Windows-x64.zip":
			_, _ = w.Write(zipData)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	mgr := New(Options{
		Repo:           "owner/sip",
		BaseURL:        srv.URL,
		CurrentVersion: "1.1.0",
		GOOS:           "windows",
		GOARCH:         "amd64",
		HTTPClient:     srv.Client(),
		detectTarget:   func(string, bool) (string, string) { return targetExe, "" },
	})

	st, err := mgr.InstallTag(context.Background(), "v1.2.0")
	if err == nil {
		t.Fatal("expected checksum mismatch error")
	}
	if st.Phase != "error" || st.Error != "checksum_mismatch" {
		t.Fatalf("state = (%q, %q), want (error, checksum_mismatch)", st.Phase, st.Error)
	}
	got, _ := os.ReadFile(targetExe)
	if string(got) != "original-binary" {
		t.Fatalf("target binary was modified on checksum failure: %q", string(got))
	}
}

func TestValidateZipRejectsZipSlip(t *testing.T) {
	tmp := t.TempDir()
	evilZip := filepath.Join(tmp, "evil.zip")
	if err := os.WriteFile(evilZip, makeZipBytes(t, map[string][]byte{"../escape.txt": []byte("bad")}), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := ValidateZip(evilZip); err == nil {
		t.Fatal("expected ValidateZip to reject path traversal")
	}
	if err := ExtractZip(evilZip, filepath.Join(tmp, "out")); err == nil {
		t.Fatal("expected ExtractZip to reject path traversal")
	}
}

func TestCleanOldExecutables(t *testing.T) {
	tmp := t.TempDir()
	exe := filepath.Join(tmp, "Sip.exe")
	stale := filepath.Join(tmp, ".Sip.exe.old-1111")
	current := filepath.Join(tmp, ".Sip.exe.old-2222")
	userFile := filepath.Join(tmp, "notes.txt")
	for _, p := range []string{exe, stale, current, userFile} {
		if err := os.WriteFile(p, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	cleanOldExecutables(exe, 2222)
	if _, err := os.Stat(stale); !os.IsNotExist(err) {
		t.Fatal("expected stale backup to be removed")
	}
	if _, err := os.Stat(current); err != nil {
		t.Fatal("expected current PID backup to remain")
	}
	if _, err := os.Stat(userFile); err != nil {
		t.Fatal("expected unrelated user file to remain")
	}
}

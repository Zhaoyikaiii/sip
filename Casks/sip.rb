cask "sip" do
  version "1.1.0"
  sha256 "e560050008d0ed1df6b155b98fe90cb5e057b172f02b589e3fa4b19ac9f3c327"

  url "https://github.com/Zhaoyikaiii/sip/releases/download/v#{version}/Sip-#{version}-macOS-arm64.zip"
  name "Sip"
  desc "Minimal Raycast-inspired workday hydration desktop tray app"
  homepage "https://github.com/Zhaoyikaiii/sip"

  depends_on macos: ">= :monterey"
  depends_on arch: :arm64

  app "Sip.app"

  zap trash: [
    "~/Library/Application Support/sip",
  ]
end

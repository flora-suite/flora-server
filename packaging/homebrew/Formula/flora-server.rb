class FloraServer < Formula
  desc "Flora Server API service"
  homepage "https://github.com/flora-suite/flora-server"
  version "0.1.0" # Update this and both SHA-256 values for every release.
  license "MIT"

  if Hardware::CPU.arm?
    url "https://github.com/flora-suite/flora-server/releases/download/v#{version}/flora-server-#{version}-darwin-arm64.tar.gz"
    sha256 "REPLACE_WITH_DARWIN_ARM64_ARCHIVE_SHA256"
  else
    url "https://github.com/flora-suite/flora-server/releases/download/v#{version}/flora-server-#{version}-darwin-x64.tar.gz"
    sha256 "REPLACE_WITH_DARWIN_X64_ARCHIVE_SHA256"
  end

  def install
    bin.install "flora-server"
  end

  test do
    assert_match "flora-server #{version}", shell_output("#{bin}/flora-server --version")
  end
end

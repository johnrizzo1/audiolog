{ pkgs, lib, config, inputs, ... }:

{
  packages = with pkgs; [
    git
    nodejs_20
    electron
    whisper-cpp
    (python3.withPackages (ps: with ps; [
      requests
      numpy
      pandas
      matplotlib
      scikit-learn
    ]))
    # Audio processing and build tools for whisper.cpp
    ffmpeg
    cmake
    gcc
  ];

  languages.python.enable = true;
  languages.python.venv.enable = true;
  languages.javascript.enable = true;
  languages.javascript.npm.enable = true;
  languages.typescript.enable = true;

  # Scripts for AudioLog development
  scripts = {
    audiolog-dev = {
      exec = "electron src/main.js --dev";
      description = "Start AudioLog in development mode";
    };
    
    audiolog-start = {
      exec = "electron src/main.js";
      description = "Start AudioLog in production mode";
    };
    
    audiolog-build = {
      exec = "electron-builder";
      description = "Build AudioLog for distribution";
    };
  };

  # Environment variables
  env = {
    ELECTRON_ENABLE_LOGGING = "1";
    NODE_ENV = "development";
  };

  # Development services (we'll add Qdrant here later)
  services = {
    # Future: Qdrant vector database will be added here
  };

  # Pre-commit hooks for code quality
  # pre-commit.hooks = {
  git-hooks.hooks = {
    eslint = {
      enable = true;
      files = "\\.(js|ts|jsx|tsx)$";
    };
    prettier = {
      enable = true;
      files = "\\.(js|ts|jsx|tsx|json|css|html)$";
    };
  };

  # See full reference at https://devenv.sh/reference/options/
}

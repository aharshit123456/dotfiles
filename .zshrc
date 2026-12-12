alias ide='zed'

# Java 21 Configuration
export JAVA_HOME="/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"

# Android SDK Configuration
export ANDROID_HOME="/opt/homebrew/share/android-commandlinetools"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$PATH"

# >>> mamba initialize >>>
# !! Contents within this block are managed by 'micromamba shell init' !!
export MAMBA_EXE='/Users/abcom/.local/bin/micromamba';
export MAMBA_ROOT_PREFIX='/Users/abcom/micromamba';
__mamba_setup="$("$MAMBA_EXE" shell hook --shell zsh --root-prefix "$MAMBA_ROOT_PREFIX" 2> /dev/null)"
if [ $? -eq 0 ]; then
    eval "$__mamba_setup"
else
    alias micromamba="$MAMBA_EXE"  # Fallback on help from micromamba activate
fi
unset __mamba_setup
# <<< mamba initialize <<<

## [Completion]
## Completion scripts setup. Remove the following line to uninstall
[[ -f /Users/abcom/.dart-cli-completion/zsh-config.zsh ]] && . /Users/abcom/.dart-cli-completion/zsh-config.zsh || true
## [/Completion]

export PATH="/Users/abcom/.shorebird/bin:$PATH"

# >>> sakura shell >>>  (prompt + nicer everyday tools; skipped inside AI-agent shells so their output stays plain)
if [[ -o interactive && -z "$CLAUDECODE" ]]; then
  eval "$(starship init zsh)"                       # prompt: ~/.config/starship.toml
  eval "$(zoxide init zsh)"                         # z famc  -> jump to a folder you've visited
  source <(fzf --zsh)                               # ctrl-r fuzzy history, ctrl-t file picker
  export FZF_DEFAULT_OPTS="--height 40% --layout reverse --border rounded --color=bg+:#2a1d3a,fg+:#f3ecff,hl:#ff8fc7,hl+:#ff8fc7,pointer:#ff8fc7,prompt:#c9a7ff,info:#8a72a6,border:#5a4470"
  export BAT_THEME="ansi"
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -la --icons=auto --group-directories-first --git --time-style=relative'
  alias lt='eza --tree --level=2 --icons=auto --git-ignore'
  alias cat='bat --paging=never --style=plain'
  alias wall="$HOME/.config/sakura-widgets/wall.sh"   # wall next | wall private off | wall 3
  alias md='glow'                                   # md README.md -> pretty markdown
  [[ "$TERM_PROGRAM" == ghostty && $SHLVL -le 1 ]] && fastfetch   # splash in new Ghostty windows
  alias bonsai="cbonsai -l -i -w 8 -t 0.04 -L 40 -M 6 -c '❀,✿,*,&' -k 175,95,218,137"   # sakura bonsai (no -m: the message box crashes cbonsai 1.4.2), keeps growing; q to quit
  alias slacktheme='pbcopy < ~/.cache/sakura-widgets/slack-theme.txt && echo "Slack theme copied — paste it in Slack > Preferences > Themes"'
  alias keys='bat --paging=never --style=plain -l md ~/.config/SHORTCUTS.md'
fi
# <<< sakura shell <<<

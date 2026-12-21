#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

DEPLOY_USER="${DEPLOY_USER:-root}"
DEPLOY_PATH="${DEPLOY_PATH:-/root/cfgames-open}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"
SKIP_BUILD=false
SKIP_FRONTEND=false
DRY_RUN=false

usage() {
    cat <<EOF
Deploy CF Games Open to a DigitalOcean droplet.

Usage:
  $0 [options] [user@]host

Arguments:
  [user@]host    SSH target (overrides DEPLOY_HOST / DEPLOY_USER)

Environment variables:
  DEPLOY_HOST    Droplet hostname or IP (alternative to positional argument)
  DEPLOY_USER    SSH user (default: root)
  DEPLOY_PATH    Remote app directory (default: /root/cfgames-open)
  DEPLOY_BRANCH  Git branch to deploy (default: main)

Options:
  --skip-build      Accepted for compatibility. The frontend is built on the
                    droplet inside the nginx image, so there is no local build.
  --skip-frontend   Keep the running nginx image and rebuild only the backend
  --dry-run         Print commands without executing them
  -h, --help        Show this help message

Examples:
  $0 root@203.0.113.10
  DEPLOY_BRANCH=main $0 cfmf.cfgames.site
  $0 --skip-frontend root@203.0.113.10

Notes:
  - Pulls ${DEPLOY_BRANCH} on the droplet, builds the backend and nginx images
    while the current containers keep running, then replaces containers only
    after the builds succeed. The frontend is built inside the nginx image
    from the checked-out commit, using Node 24.21.0.
  - Push the commit you want to deploy to origin before running this script.
  - Clones the repo on first deploy if ${DEPLOY_PATH} does not exist yet.
  - Production database.db is never copied from local to the droplet.
EOF
}

log() {
    echo "==> $*"
}

run() {
    if [[ "${DRY_RUN}" == true ]]; then
        echo "[dry-run] $*"
    else
        "$@"
    fi
}

require_command() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "Error: required command not found: $1" >&2
        exit 1
    fi
}

SSH_TARGET=""

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            -h|--help)
                usage
                exit 0
                ;;
            --skip-build)
                SKIP_BUILD=true
                shift
                ;;
            --skip-frontend)
                SKIP_FRONTEND=true
                shift
                ;;
            --dry-run)
                DRY_RUN=true
                shift
                ;;
            -*)
                echo "Error: unknown option: $1" >&2
                usage
                exit 1
                ;;
            *)
                if [[ -n "${SSH_TARGET}" ]]; then
                    echo "Error: unexpected argument: $1" >&2
                    usage
                    exit 1
                fi
                SSH_TARGET="$1"
                shift
                ;;
        esac
    done
}

resolve_ssh_target() {
    if [[ -z "${SSH_TARGET}" && -n "${DEPLOY_HOST:-}" ]]; then
        SSH_TARGET="${DEPLOY_USER}@${DEPLOY_HOST}"
    fi

    if [[ -z "${SSH_TARGET}" ]]; then
        echo "Error: deploy target is required." >&2
        usage
        exit 1
    fi

    if [[ "${SSH_TARGET}" != *@* ]]; then
        SSH_TARGET="${DEPLOY_USER}@${SSH_TARGET}"
    fi
}

run_remote() {
    local remote_cmd="$1"

    if [[ "${DRY_RUN}" == true ]]; then
        echo "[dry-run] ssh ${SSH_TARGET} <<'REMOTE'"
        echo "${remote_cmd}"
        echo "REMOTE"
    else
        ssh "${SSH_TARGET}" "${remote_cmd}"
    fi
}

prepare_remote() {
    local repo_url
    repo_url="$(git -C "${REPO_ROOT}" remote get-url origin)"

    log "Ensuring repo exists and is up to date on ${SSH_TARGET}"

    local remote_cmd
    remote_cmd=$(cat <<EOF
set -euo pipefail
if [[ ! -d '${DEPLOY_PATH}/.git' ]]; then
    mkdir -p '$(dirname "${DEPLOY_PATH}")'
    git clone '${repo_url}' '${DEPLOY_PATH}'
fi
cd '${DEPLOY_PATH}'
git fetch origin
git checkout '${DEPLOY_BRANCH}'
git pull --ff-only origin '${DEPLOY_BRANCH}'
mkdir -p '${DEPLOY_PATH}/frontend/www'
echo "Checked out \$(git rev-parse --short HEAD) on ${DEPLOY_BRANCH}"
EOF
)

    run_remote "${remote_cmd}"
}

# The home-page stickers in frontend/public/images/stickers were previously
# excluded from git and are still untracked. Until they are committed and
# pushed, a build from the git checkout would drop them. Prefer the stickers
# already served by the previous deployment; use the local copies only when
# the droplet has none. The image uses these only when the checkout itself
# does not contain stickers.
prepare_stickers() {
    local remote_cmd
    remote_cmd=$(cat <<EOF
set -euo pipefail
cd '${DEPLOY_PATH}'
mkdir -p frontend/.deploy-stickers
if [[ -d frontend/public/images/stickers ]] && [[ -n "\$(find frontend/public/images/stickers -type f ! -name .DS_Store -print -quit)" ]]; then
    echo "Stickers are present in the checkout."
    echo SOURCE
elif [[ -d frontend/www/images/stickers ]] && [[ -n "\$(find frontend/www/images/stickers -type f ! -name .DS_Store -print -quit)" ]]; then
    rm -rf frontend/.deploy-stickers
    mkdir -p frontend/.deploy-stickers
    cp -R frontend/www/images/stickers/. frontend/.deploy-stickers/
    echo "Using stickers from the currently deployed frontend."
    echo PREVIOUS
else
    echo "No stickers found on the droplet."
    echo MISSING
fi
EOF
)

    log "Preparing home-page stickers for the frontend image"
    if [[ "${DRY_RUN}" == true ]]; then
        run_remote "${remote_cmd}"
        if [[ -d "${REPO_ROOT}/frontend/public/images/stickers" ]]; then
            echo "[dry-run] rsync local stickers to ${SSH_TARGET}:${DEPLOY_PATH}/frontend/.deploy-stickers/ if the droplet has none"
        fi
        return 0
    fi

    local status
    status="$(ssh "${SSH_TARGET}" "${remote_cmd}")"
    echo "${status}" | grep -v -E '^(SOURCE|PREVIOUS|MISSING)$' || true
    status="$(echo "${status}" | tail -n 1)"

    if [[ "${status}" == "MISSING" ]]; then
        if [[ -d "${REPO_ROOT}/frontend/public/images/stickers" ]]; then
            log "Uploading local home-page stickers"
            rsync -az --delete --chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r \
                --exclude='.DS_Store' \
                "${REPO_ROOT}/frontend/public/images/stickers/" \
                "${SSH_TARGET}:${DEPLOY_PATH}/frontend/.deploy-stickers/"
        else
            log "Warning: no home-page stickers are available for the frontend build"
        fi
    fi
}

restart_containers() {
    log "Building images on ${SSH_TARGET} while the current containers keep running"

    local build_cmd
    local up_cmd
    if [[ "${SKIP_FRONTEND}" == true ]]; then
        build_cmd="docker compose build backend"
        up_cmd="docker compose up -d --no-build"
    else
        build_cmd="docker compose build"
        up_cmd="docker compose up -d"
    fi

    local remote_cmd
    remote_cmd=$(cat <<EOF
set -euo pipefail
cd '${DEPLOY_PATH}'
if [[ '${SKIP_FRONTEND}' == true ]] && ! docker image inspect cfgames-nginx >/dev/null 2>&1; then
    echo "Error: --skip-frontend was set, but the cfgames-nginx image does not exist yet. Run a full deploy first." >&2
    exit 1
fi
${build_cmd}
echo "Build finished. Replacing containers."
${up_cmd}
docker compose ps
EOF
)

    run_remote "${remote_cmd}"
}

main() {
    parse_args "$@"
    resolve_ssh_target

    require_command ssh
    require_command git

    log "Deploy target: ${SSH_TARGET}"
    log "Remote path: ${DEPLOY_PATH}"
    log "Branch: ${DEPLOY_BRANCH}"

    if [[ "${SKIP_BUILD}" == true ]]; then
        log "--skip-build has no effect: the frontend is built on the droplet"
    fi

    prepare_remote

    if [[ "${SKIP_FRONTEND}" == false ]]; then
        require_command rsync
        prepare_stickers
    else
        log "Skipping frontend image rebuild"
    fi

    restart_containers

    log "Deploy complete"
    log "Production database was not modified."
}

main "$@"

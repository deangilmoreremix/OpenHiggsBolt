#!/usr/bin/env bash
# deploy-beam.sh — OpenHiggsBolt Beam deployment script
# Usage: ./scripts/deploy-beam.sh [options] <service-name>
#
# Supports: list, validate, dry-run, deploy, status, stop, cleanup
# All operations are non-destructive by default; actual deployment requires --apply.

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Main repo root (not worktree) - /Users/deanellgilmore/Downloads/openbolt/OpenHiggsBolt
REPO_ROOT="/Users/deanellgilmore/Downloads/openbolt/OpenHiggsBolt"
BEAM_CONTEXT="${BEAM_CONTEXT:-default}"
BEAM_WORKSPACE="${BEAM_WORKSPACE:-c5880882-d0df-4abf-99df-d2febbc5d8a0}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $*"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }
log_success() { echo -e "${GREEN}[OK]${NC} $*"; }

# Service definitions (source of truth)
# Format: name|source_dir|entry_point|deploy_type|port|disk_name|disk_path|disk_size|min_replicas|max_replicas|keep_warm|always_on|cpu|memory|secrets|consuming_app|shared
SERVICES=(
    "openchatcut|apps/openchatcut|Dockerfile.beam|docker|5199|openchatcut-data|/home/node/.openchatcut|10Gi|1|1|300|true|2|4Gi||OpenHiggsBolt (SmartChat)|false"
    "smartvid-downloader|apps/smartvid|Dockerfile.beam|docker|3000|smartvid-data|/data|10Gi|0|1|300|false|2|4Gi|VIDBEE_GATE_TOKEN,SMARTVID_GATE_TOKEN|OpenHiggsBolt (Media Hub)|true"
    "agentsdr|apps/agentsdr|beam/app.py|pod|3000|agentsdr-data|/data|20Gi|0|1|1800|false|2|4Gi|BETTER_AUTH_SECRET,INTEGRATION_CREDENTIALS_KEY,UNSUBSCRIBE_SECRET,SMARTAGENTSDR_SSO_SECRET,SMARTAGENTSDR_OPERATOR_EMAILS|OpenHiggsBolt (SmartAgentSDR)|false"
    "opengrab-worker|NOT_IN_MAINLINE (remix-new-editor only)|beam_app.py|docker|3000|opengrab-data|/data|10Gi|0|1|300|false|2|4Gi|MEDIA_WORKER_SECRET|OpenHiggsBolt (Media Hub)|true"
    "smartvideo-smartsales-ai|external|external|docker|8080|smartvideo-smartsales-ai-data|/data|10Gi|1|1|0|true|2|4Gi||OpenHiggsBolt (SmartReports)|false"
    "decroche|.kilo/worktrees/chatcut-add-on/apps/decroche|beam.yaml|pod|3000|decroche-data|/var/decroche|10Gi|1|1|0|true|2|4Gi||Unknown|false"
)

# Helper: find service by name
get_service() {
    local name="$1"
    for svc in "${SERVICES[@]}"; do
        IFS='|' read -r svc_name source_dir entry_point deploy_type port disk_name disk_path disk_size min_replicas max_replicas keep_warm always_on cpu memory secrets consuming_app shared <<< "$svc"
        if [[ "$svc_name" == "$name" ]]; then
            echo "$svc"
            return 0
        fi
    done
    return 1
}

# Helper: parse service fields
parse_service() {
    local svc="$1"
    IFS='|' read -r SVC_NAME SVC_SOURCE_DIR SVC_ENTRY_POINT SVC_DEPLOY_TYPE SVC_PORT \
        SVC_DISK_NAME SVC_DISK_PATH SVC_DISK_SIZE \
        SVC_MIN_REPLICAS SVC_MAX_REPLICAS SVC_KEEP_WARM SVC_ALWAYS_ON \
        SVC_CPU SVC_MEMORY SVC_SECRETS SVC_CONSUMING_APP SVC_SHARED <<< "$svc"
}

# Verify Beam CLI and workspace
verify_beam() {
    log_info "Verifying Beam CLI..."
    if ! command -v beam >/dev/null 2>&1; then
        log_error "beam CLI not found. Install: python3 -m pip install beam-client"
        return 1
    fi

    local whoami
    whoami=$(beam whoami 2>/dev/null) || { log_error "beam login required"; return 1; }
    log_info "Logged in as: $whoami"

    # Verify workspace
    local deployments
    deployments=$(beam deployment list --format json --context "$BEAM_CONTEXT" 2>/dev/null) || { log_error "Failed to list deployments"; return 1; }

    # Check if our workspace is accessible
    log_info "Beam context: $BEAM_CONTEXT, workspace: $BEAM_WORKSPACE"
    log_success "Beam CLI verified"
}

# List registered services
cmd_list() {
    log_info "Registered services (from deploy-beam.sh config):"
    echo
    printf "%-20s %-10s %-10s %-8s %-8s %-8s %-12s %s\n" "SERVICE" "TYPE" "PORT" "DISK" "CPU" "MEM" "REPLICAS" "STATUS"
    printf "%-20s %-10s %-10s %-8s %-8s %-8s %-12s %s\n" "------" "----" "----" "----" "---" "---" "--------" "------"

    for svc in "${SERVICES[@]}"; do
        parse_service "$svc"
        local status="CONFIGURED"
        # Check if deployed
        local deployed
        deployed=$(beam deployment list --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if d['name'] == '$SVC_NAME' and d.get('active'):
        print('ACTIVE')
        break
" 2>/dev/null || true)
        if [[ -n "$deployed" ]]; then
            status="ACTIVE"
        else
            status="NOT DEPLOYED"
        fi

        printf "%-20s %-10s %-10s %-8s %-8s %-8s %-12s %s\n" \
            "$SVC_NAME" "$SVC_DEPLOY_TYPE" "$SVC_PORT" "$SVC_DISK_NAME" "$SVC_CPU" "$SVC_MEMORY" \
            "${SVC_MIN_REPLICAS}-${SVC_MAX_REPLICAS}" "$status"
    done
}

# Validate service configuration
cmd_validate() {
    local service_name="$1"
    local svc
    svc=$(get_service "$service_name") || { log_error "Unknown service: $service_name"; return 1; }
    parse_service "$svc"

    log_info "Validating configuration for: $SVC_NAME"
    local errors=0

    # Check source directory exists
    if [[ "$SVC_SOURCE_DIR" != "external" && "$SVC_SOURCE_DIR" != "NOT_IN_MAINLINE"* && ! -d "$REPO_ROOT/$SVC_SOURCE_DIR" ]]; then
        log_error "Source directory not found: $REPO_ROOT/$SVC_SOURCE_DIR"
        ((errors++))
    fi

    # Check entry point exists
    if [[ "$SVC_ENTRY_POINT" != "external" && "$SVC_SOURCE_DIR" != "NOT_IN_MAINLINE"* && ! -e "$REPO_ROOT/$SVC_SOURCE_DIR/$SVC_ENTRY_POINT" ]]; then
        log_error "Entry point not found: $REPO_ROOT/$SVC_SOURCE_DIR/$SVC_ENTRY_POINT"
        ((errors++))
    fi

    # Check required secrets exist in Beam
    if [[ -n "$SVC_SECRETS" && "$SVC_SOURCE_DIR" != "NOT_IN_MAINLINE"* ]]; then
        IFS=',' read -ra secret_names <<< "$SVC_SECRETS"
        for secret in "${secret_names[@]}"; do
            if ! beam secret show "$secret" --context "$BEAM_CONTEXT" >/dev/null 2>&1; then
                log_error "Missing Beam secret: $secret"
                ((errors++))
            fi
        done
    fi

    # Check disk exists
    local disk_exists
    disk_exists=$(beam disk list --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
disks=data.get('disks', data)
for d in disks:
    if d['name'] == '$SVC_DISK_NAME':
        print('yes')
        break
" 2>/dev/null || true)
    if [[ -z "$disk_exists" ]]; then
        log_warn "Disk $SVC_DISK_NAME not found in Beam (will be created on deploy)"
    fi

    # Cost policy validation
    if [[ "$SVC_MIN_REPLICAS" -gt 0 ]]; then
        log_warn "Cost policy: min_replicas > 0 (${SVC_MIN_REPLICAS}). Target is 0."
    fi
    if [[ "$SVC_ALWAYS_ON" == "true" && "$SVC_MIN_REPLICAS" -gt 0 ]]; then
        log_warn "Cost policy: always_on with min_replicas > 0 will bill 24/7."
    fi
    if [[ "$SVC_KEEP_WARM" -gt 60 ]]; then
        log_warn "Cost policy: keep_warm_seconds (${SVC_KEEP_WARM}) > 60 target."
    fi

    if [[ $errors -eq 0 ]]; then
        log_success "Validation passed for $SVC_NAME"
        return 0
    else
        log_error "Validation failed with $errors error(s)"
        return 1
    fi
}

# Validate all services
cmd_validate_all() {
    log_info "Validating all services..."
    local failed=0
    for svc in "${SERVICES[@]}"; do
        parse_service "$svc"
        if ! cmd_validate "$SVC_NAME"; then
            ((failed++))
        fi
        echo
    done
    if [[ $failed -eq 0 ]]; then
        log_success "All services validated"
    else
        log_error "$failed service(s) failed validation"
        return 1
    fi
}

# Dry-run deployment
cmd_dry_run() {
    local service_name="$1"
    local svc
    svc=$(get_service "$service_name") || { log_error "Unknown service: $service_name"; return 1; }
    parse_service "$svc"

    log_info "DRY RUN: Would deploy $SVC_NAME"
    echo "  Source: $SVC_SOURCE_DIR"
    echo "  Entry:  $SVC_ENTRY_POINT"
    echo "  Type:   $SVC_DEPLOY_TYPE"
    echo "  Port:   $SVC_PORT"
    echo "  Disk:   $SVC_DISK_NAME ($SVC_DISK_SIZE) -> $SVC_DISK_PATH"
    echo "  CPU:    $SVC_CPU"
    echo "  Memory: $SVC_MEMORY"
    echo "  Replicas: $SVC_MIN_REPLICAS - $SVC_MAX_REPLICAS"
    echo "  Keep warm: ${SVC_KEEP_WARM}s"
    echo "  Always on: $SVC_ALWAYS_ON"
    echo "  Secrets: ${SVC_SECRETS:-none}"
    echo "  Consuming: $SVC_CONSUMING_APP"
    echo "  Shared: $SVC_SHARED"

    # Build the beam deploy command
    local cmd=("beam" "deploy")
    if [[ "$SVC_DEPLOY_TYPE" == "docker" ]]; then
        cmd+=("--dockerfile" "$SVC_SOURCE_DIR/$SVC_ENTRY_POINT")
    elif [[ "$SVC_DEPLOY_TYPE" == "pod" ]]; then
        cmd+=("$SVC_SOURCE_DIR/$SVC_ENTRY_POINT")
    fi
    cmd+=("--name" "$SVC_NAME" "--port" "$SVC_PORT")
    cmd+=("--cpu" "$SVC_CPU" "--memory" "$SVC_MEMORY")
    cmd+=("--disk" "$SVC_DISK_NAME:$SVC_DISK_PATH:$SVC_DISK_SIZE")
    if [[ "$SVC_ALWAYS_ON" == "true" ]]; then
        cmd+=("--always-on")
    else
        cmd+=("--scale-to-zero" "--min-replicas" "$SVC_MIN_REPLICAS" "--max-replicas" "$SVC_MAX_REPLICAS" "--keep-warm-seconds" "$SVC_KEEP_WARM")
    fi
    if [[ -n "$SVC_SECRETS" ]]; then
        IFS=',' read -ra secret_names <<< "$SVC_SECRETS"
        for secret in "${secret_names[@]}"; do
            cmd+=("--secrets" "$secret")
        done
    fi
    cmd+=("--context" "$BEAM_CONTEXT" "--format" "json")

    echo
    echo "Command:"
    printf '  %s\n' "${cmd[*]}"
}

# Deploy a service
cmd_deploy() {
    local service_name="$1"
    local apply="${2:-false}"
    local svc
    svc=$(get_service "$service_name") || { log_error "Unknown service: $service_name"; return 1; }
    parse_service "$svc"

    if [[ "$apply" != "true" ]]; then
        log_error "Deployment requires --apply flag. Run with --apply to confirm."
        cmd_dry_run "$service_name"
        return 1
    fi

    # Validate first
    if ! cmd_validate "$service_name"; then
        log_error "Validation failed. Aborting deploy."
        return 1
    fi

    # Check for existing active deployment
    local existing
    existing=$(beam deployment list --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if d['name'] == '$SVC_NAME' and d.get('active'):
        print(d['id'])
        break
" 2>/dev/null || true)
    if [[ -n "$existing" ]]; then
        log_warn "Active deployment found for $SVC_NAME (id: $existing). Stopping it first..."
        beam deployment stop "$existing" --context "$BEAM_CONTEXT"
    fi

    log_info "Deploying $SVC_NAME..."

    local cmd=("beam" "deploy")
    if [[ "$SVC_DEPLOY_TYPE" == "docker" ]]; then
        cmd+=("--dockerfile" "$SVC_SOURCE_DIR/$SVC_ENTRY_POINT")
    elif [[ "$SVC_DEPLOY_TYPE" == "pod" ]]; then
        cmd+=("$SVC_SOURCE_DIR/$SVC_ENTRY_POINT")
    else
        log_error "Unknown deploy type: $SVC_DEPLOY_TYPE"
        return 1
    fi
    cmd+=("--name" "$SVC_NAME" "--port" "$SVC_PORT")
    cmd+=("--cpu" "$SVC_CPU" "--memory" "$SVC_MEMORY")
    cmd+=("--disk" "$SVC_DISK_NAME:$SVC_DISK_PATH:$SVC_DISK_SIZE")
    if [[ "$SVC_ALWAYS_ON" == "true" ]]; then
        cmd+=("--always-on")
    else
        cmd+=("--scale-to-zero" "--min-replicas" "$SVC_MIN_REPLICAS" "--max-replicas" "$SVC_MAX_REPLICAS" "--keep-warm-seconds" "$SVC_KEEP_WARM")
    fi
    if [[ -n "$SVC_SECRETS" ]]; then
        IFS=',' read -ra secret_names <<< "$SVC_SECRETS"
        for secret in "${secret_names[@]}"; do
            cmd+=("--secrets" "$secret")
        done
    fi
    cmd+=("--context" "$BEAM_CONTEXT" "--format" "json")

    log_info "Running: ${cmd[*]}"
    local result
    result=$("${cmd[@]}")
    log_success "Deployed $SVC_NAME"
    echo "$result"

    # Wait for deployment to be ready
    local deploy_id
    deploy_id=$(echo "$result" | python3 -c "
import json,sys
data=json.load(sys.stdin)
print(data.get('deployment_id', ''))
")
    if [[ -n "$deploy_id" ]]; then
        log_info "Waiting for deployment to be ready..."
        beam deployment wait "$deploy_id" --context "$BEAM_CONTEXT" --timeout 300
    fi

    # Register endpoint if applicable
    if [[ "$SVC_NAME" == "opengrab-worker" ]]; then
        log_info "Registering endpoint..."
        node "$SCRIPT_DIR/beam-deploy-registered.mjs" "$SVC_NAME" "$deploy_id"
    fi
}

# Stop a service
cmd_stop() {
    local service_name="$1"
    local svc
    svc=$(get_service "$service_name") || { log_error "Unknown service: $service_name"; return 1; }
    parse_service "$svc"

    local deployment_id
    deployment_id=$(beam deployment list --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if d['name'] == '$SVC_NAME' and d.get('active'):
        print(d['id'])
        break
" 2>/dev/null || true)

    if [[ -z "$deployment_id" ]]; then
        log_warn "No active deployment found for $SVC_NAME"
        return 0
    fi

    log_info "Stopping $SVC_NAME (id: $deployment_id)..."
    beam deployment stop "$deployment_id" --context "$BEAM_CONTEXT"
    log_success "Stopped $SVC_NAME"
}

# Status of a service
cmd_status() {
    local service_name="$1"
    local svc
    svc=$(get_service "$service_name") || { log_error "Unknown service: $service_name"; return 1; }
    parse_service "$svc"

    log_info "Status for $SVC_NAME:"
    local deployment
    deployment=$(beam deployment list --details --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if d['name'] == '$SVC_NAME':
        print(json.dumps(d))
        break
" 2>/dev/null || true)

    if [[ -z "$deployment" ]]; then
        echo "  No deployment found"
    else
        echo "$deployment" | python3 -m json.tool
    fi

    # Container status
    local container
    container=$(beam container list --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if d['stub_id'] in [d2['stub_id'] for d2 in json.loads('''$deployment''') if d2.get('stub_id')]:
        print(json.dumps(d))
" 2>/dev/null || true)
    if [[ -n "$container" ]]; then
        echo "Container:"
        echo "$container" | python3 -m json.tool
    fi
}

# Cleanup inactive deployments
cmd_cleanup() {
    local apply="${1:-false}"
    log_info "Finding inactive deployments..."

    local to_delete=()
    beam deployment list --details --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if not d.get('active'):
        print(d['id'])
"

    if [[ "$apply" != "true" ]]; then
        log_info "DRY RUN: Would delete the above deployments. Run with --apply to confirm."
        return 0
    fi

    log_warn "Deleting inactive deployments..."
    beam deployment list --details --format json --context "$BEAM_CONTEXT" 2>/dev/null | python3 -c "
import json,sys
data=json.load(sys.stdin)
for d in data:
    if not d.get('active'):
        print(d['id'])
" | while read -r id; do
        if [[ -n "$id" ]]; then
            log_info "Deleting deployment $id..."
            beam deployment delete "$id" --context "$BEAM_CONTEXT" || log_warn "Failed to delete $id"
        fi
    done
    log_success "Cleanup complete"
}

# Help
cmd_help() {
    cat <<EOF
Usage: $0 [options] <command> [service-name]

Commands:
  list                    List all registered services and their status
  validate [service]      Validate service configuration (or all if none specified)
  dry-run <service>       Show what would be deployed without deploying
  deploy <service>        Deploy a service (requires --apply)
  stop <service>          Stop an active deployment
  status <service>        Show deployment and container status
  cleanup                 List inactive deployments (use --apply to delete)

Options:
  --apply                 Actually perform the action (required for deploy, cleanup)
  --context <name>        Beam context (default: $BEAM_CONTEXT)
  --workspace <id>        Beam workspace ID (default: $BEAM_WORKSPACE)
  -h, --help              Show this help

Examples:
  $0 list
  $0 validate
  $0 validate openchatcut
  $0 dry-run openchatcut
  $0 deploy openchatcut --apply
  $0 stop smartvid-downloader
  $0 status agentsdr
  $0 cleanup --apply

Registered services: ${SERVICES[@]/%|*/}
EOF
}

# Main
main() {
    local command=""
    local service=""
    local apply="false"

    while [[ $# -gt 0 ]]; do
        case $1 in
            --apply) apply="true" ;;
            --context) BEAM_CONTEXT="$2"; shift ;;
            --workspace) BEAM_WORKSPACE="$2"; shift ;;
            -h|--help) cmd_help; exit 0 ;;
            list|validate|dry-run|deploy|stop|status|cleanup)
                command="$1"
                shift
                if [[ $# -gt 0 && "$1" != --* ]]; then
                    service="$1"
                    shift
                fi
                ;;
            *)
                log_error "Unknown option: $1"
                cmd_help
                exit 1
                ;;
        esac
    done

    if [[ -z "$command" ]]; then
        cmd_help
        exit 1
    fi

    verify_beam || exit 1

    case "$command" in
        list) cmd_list ;;
        validate)
            if [[ -n "$service" ]]; then
                cmd_validate "$service"
            else
                cmd_validate_all
            fi
            ;;
        dry-run)
            if [[ -z "$service" ]]; then log_error "Service name required for dry-run"; exit 1; fi
            cmd_dry_run "$service"
            ;;
        deploy)
            if [[ -z "$service" ]]; then log_error "Service name required for deploy"; exit 1; fi
            cmd_deploy "$service" "$apply"
            ;;
        stop)
            if [[ -z "$service" ]]; then log_error "Service name required for stop"; exit 1; fi
            cmd_stop "$service"
            ;;
        status)
            if [[ -z "$service" ]]; then log_error "Service name required for status"; exit 1; fi
            cmd_status "$service"
            ;;
        cleanup)
            cmd_cleanup "$apply"
            ;;
        *) log_error "Unknown command: $command"; cmd_help; exit 1 ;;
    esac
}

main "$@"
"""Trusted local document discovery and safe loading for policy files."""

from pathlib import Path

from app.rag.models import RawPolicyFile

SUPPORTED_EXTENSIONS = {".md", ".txt"}


class DocumentLoadError(ValueError):
    """Raised when a policy file cannot be safely loaded."""


def discover_policy_files(policies_dir: str | Path) -> list[Path]:
    """Recursively discover supported Markdown/text policy files under policies_dir."""
    root = Path(policies_dir).resolve()
    if not root.exists():
        raise DocumentLoadError(f"Policies directory does not exist: {root}")
    if not root.is_dir():
        raise DocumentLoadError(f"Policies path is not a directory: {root}")

    discovered: list[Path] = []
    for candidate in sorted(root.rglob("*")):
        if not candidate.is_file():
            continue
        if candidate.name.startswith("."):
            continue
        if candidate.suffix.lower() not in SUPPORTED_EXTENSIONS:
            continue

        resolved = candidate.resolve()
        # Guard against symlinks escaping the trusted policies directory
        try:
            resolved.relative_to(root)
        except ValueError as exc:
            raise DocumentLoadError(f"Refusing file outside policies root: {candidate}") from exc

        discovered.append(resolved)

    return discovered


def load_policy_file(file_path: Path, policies_root: Path | None = None) -> RawPolicyFile:
    """Read a trusted policy file as UTF-8 text."""
    resolved = file_path.resolve()
    if policies_root is not None:
        root = policies_root.resolve()
        try:
            rel_path = resolved.relative_to(root)
        except ValueError as exc:
            raise DocumentLoadError(f"Path outside trusted policies root: {file_path}") from exc
        source_filename = rel_path.as_posix()
    else:
        source_filename = resolved.name

    ext = resolved.suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise DocumentLoadError(f"Unsupported policy file extension '{ext}' for {source_filename}")

    try:
        raw_text = resolved.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DocumentLoadError(f"File is not valid UTF-8: {source_filename}") from exc
    except OSError as exc:
        raise DocumentLoadError(f"Failed to read {source_filename}: {exc}") from exc

    if not raw_text.strip():
        raise DocumentLoadError(f"Policy file is empty: {source_filename}")

    return RawPolicyFile(
        path=str(resolved),
        source_filename=source_filename,
        extension=ext,
        raw_text=raw_text,
    )

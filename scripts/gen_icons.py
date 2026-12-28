"""Generate multi-size PNGs, public/favicon.ico, and Windows amd64 rsrc_windows_amd64.syso from public/icon.svg."""
import os
import struct
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "public" / "icon.svg"
ICO_PATH = ROOT / "public" / "favicon.ico"
PNG256_PATH = ROOT / "public" / "icon-256.png"
SYSO_PATH = ROOT / "rsrc_windows_amd64.syso"

SIZES = [256, 128, 64, 48, 32, 16]


def render_pngs() -> list[tuple[int, bytes]]:
    svg_text = SVG_PATH.read_text(encoding="utf-8")
    results: list[tuple[int, bytes]] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        for sz in SIZES:
            page = browser.new_page(viewport={"width": sz, "height": sz}, device_scale_factor=1)
            page.set_content(
                f"<html><body style='margin:0;padding:0;background:transparent;overflow:hidden;'>"
                f"<div style='width:{sz}px;height:{sz}px;'>{svg_text.replace('width=\"256\" height=\"256\"', f'width=\"{sz}\" height=\"{sz}\"')}</div>"
                f"</body></html>"
            )
            png_bytes = page.screenshot(type="png", omit_background=True)
            results.append((sz, png_bytes))
            page.close()
        browser.close()
    return results


def build_ico(frames: list[tuple[int, bytes]]) -> bytes:
    header = struct.pack("<HHH", 0, 1, len(frames))
    entries = bytearray()
    data = bytearray()
    offset = 6 + 16 * len(frames)
    for sz, png in frames:
        b = 0 if sz >= 256 else sz
        entries += struct.pack("<BBBBHHII", b, b, 0, 0, 1, 32, len(png), offset)
        data += png
        offset += len(png)
    return header + bytes(entries) + bytes(data)


def build_rsrc_syso_amd64(frames: list[tuple[int, bytes]]) -> bytes:
    """Build a minimal valid Windows COFF x64 .syso embedding RT_ICON (3) and RT_GROUP_ICON (14)."""
    # Build GRPICONDIR payload for RT_GROUP_ICON
    grp = bytearray(struct.pack("<HHH", 0, 1, len(frames)))
    for idx, (sz, png) in enumerate(frames, start=1):
        b = 0 if sz >= 256 else sz
        grp += struct.pack("<BBBBHHIH", b, b, 0, 0, 1, 32, len(png), idx)
    grp_bytes = bytes(grp)

    # Resource tree structure:
    # Level 1 (Root): 2 ID entries -> type 3 (RT_ICON), type 14 (RT_GROUP_ICON)
    # Level 2 (Names/IDs):
    #   For type 3: len(frames) ID entries (1..N)
    #   For type 14: 1 ID entry (1)
    # Level 3 (Languages): 1 entry each (lang 0x0409)
    # Data entries (IMAGE_RESOURCE_DATA_ENTRY): N + 1 entries (16 bytes each)
    # Followed by raw resource payloads (4-byte aligned)

    def dir_hdr(num_id: int) -> bytes:
        return struct.pack("<IIHHHH", 0, 0, 0, 0, 0, num_id)

    def dir_entry(entry_id: int, offset: int, is_dir: bool) -> bytes:
        return struct.pack("<II", entry_id, (0x80000000 | offset) if is_dir else offset)

    n = len(frames)
    # Compute exact offsets inside .rsrc section
    off_root = 0
    size_root = 16 + 8 * 2  # 32

    off_l2_icon = off_root + size_root
    size_l2_icon = 16 + 8 * n

    off_l2_grp = off_l2_icon + size_l2_icon
    size_l2_grp = 16 + 8 * 1

    off_l3_icons = [off_l2_grp + size_l2_grp + i * 24 for i in range(n)]
    off_l3_grp = off_l2_grp + size_l2_grp + n * 24

    off_data_entries = off_l3_grp + 24
    # Data entries: 0..n-1 for icons, n for group icon
    off_payload_start = off_data_entries + (n + 1) * 16

    payloads = [png for _, png in frames] + [grp_bytes]
    payload_offsets: list[int] = []
    cur = off_payload_start
    for pl in payloads:
        payload_offsets.append(cur)
        cur += len(pl)
        cur = (cur + 3) & ~3

    rsrc = bytearray()
    # Level 1: Root
    rsrc += dir_hdr(2)
    rsrc += dir_entry(3, off_l2_icon, True)
    rsrc += dir_entry(14, off_l2_grp, True)

    # Level 2: RT_ICON (3)
    rsrc += dir_hdr(n)
    for i in range(n):
        rsrc += dir_entry(i + 1, off_l3_icons[i], True)

    # Level 2: RT_GROUP_ICON (14)
    rsrc += dir_hdr(1)
    rsrc += dir_entry(1, off_l3_grp, True)

    # Level 3: Languages (0x0409)
    for i in range(n):
        rsrc += dir_hdr(1)
        rsrc += dir_entry(0x0409, off_data_entries + i * 16, False)
    rsrc += dir_hdr(1)
    rsrc += dir_entry(0x0409, off_data_entries + n * 16, False)

    # IMAGE_RESOURCE_DATA_ENTRY (OffsetToData is RVA relocated against .rsrc!)
    relocs = bytearray()
    for i, pl in enumerate(payloads):
        entry_off = off_data_entries + i * 16
        rsrc += struct.pack("<IIII", payload_offsets[i], len(pl), 0, 0)
        # IMAGE_REL_AMD64_ADDR32NB = 0x0003, SymbolTableIndex = 0 ('.rsrc')
        relocs += struct.pack("<IIH", entry_off, 0, 0x0003)

    # Payloads (4-byte aligned)
    for pl in payloads:
        rsrc += pl
        pad = (-len(pl)) & 3
        if pad:
            rsrc += b"\x00" * pad

    rsrc_bytes = bytes(rsrc)
    relocs_bytes = bytes(relocs)
    num_relocs = n + 1

    # COFF File Header (20 bytes) + 1 Section Header (40 bytes) = 60 bytes
    ptr_raw = 60
    ptr_relocs = ptr_raw + len(rsrc_bytes)
    ptr_symtab = ptr_relocs + len(relocs_bytes)

    coff_hdr = struct.pack(
        "<HHIIIHH",
        0x8664,  # IMAGE_FILE_MACHINE_AMD64
        1,       # NumberOfSections
        0,       # TimeDateStamp
        ptr_symtab,
        1,       # NumberOfSymbols
        0,       # SizeOfOptionalHeader
        0x0004,  # IMAGE_FILE_LINE_NUMS_STRIPPED
    )
    sec_hdr = struct.pack(
        "<8sIIIIIIHHI",
        b".rsrc\x00\x00\x00",
        0,               # VirtualSize
        0,               # VirtualAddress
        len(rsrc_bytes), # SizeOfRawData
        ptr_raw,         # PointerToRawData
        ptr_relocs,      # PointerToRelocations
        0,               # PointerToLinenumbers
        num_relocs,      # NumberOfRelocations
        0,               # NumberOfLinenumbers
        0x40000040,      # IMAGE_SCN_CNT_INITIALIZED_DATA | IMAGE_SCN_MEM_READ
    )
    # 1 Symbol: ".rsrc" (section 1, IMAGE_SYM_CLASS_STATIC = 3)
    sym_entry = struct.pack("<8sIHHBB", b".rsrc\x00\x00\x00", 0, 1, 0, 3, 0)
    strtab = struct.pack("<I", 4)  # empty string table (4-byte size)

    return coff_hdr + sec_hdr + rsrc_bytes + relocs_bytes + sym_entry + strtab


def main():
    frames = render_pngs()
    PNG256_PATH.write_bytes(frames[0][1])
    ico = build_ico(frames)
    ICO_PATH.write_bytes(ico)
    syso = build_rsrc_syso_amd64(frames)
    SYSO_PATH.write_bytes(syso)
    print(f"Generated: {PNG256_PATH.name} ({len(frames[0][1])}B), {ICO_PATH.name} ({len(ico)}B), {SYSO_PATH.name} ({len(syso)}B)")


if __name__ == "__main__":
    main()

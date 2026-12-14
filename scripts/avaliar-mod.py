"""Ajuda a avaliar um mod para o catalog/mods.json, sem executar nada do pacote.

Uso: python -I scripts/avaliar-mod.py <pacote.zip | arquivo.asi | arquivo.dll> [...]

Para cada pacote mostra os arquivos, as DLLs que cada .asi/.dll importa (fora as do Windows:
ViceHook.dll = plugin do ViceHook) e as linhas do README que falam de onde instalar.
"""
import re
import struct
import sys
import zipfile

DO_SISTEMA = set(
    """kernel32 user32 advapi32 shell32 ole32 oleaut32 ws2_32 gdi32 gdiplus ntdll bcrypt
    bcryptprimitives crypt32 shlwapi winmm version dbghelp psapi comctl32 comdlg32 d3d11 d3d12
    dxgi dwmapi winhttp wininet iphlpapi userenv secur32 setupapi hid xinput1_4 d3dcompiler_47
    imm32 uxtheme propsys mmdevapi avrt dinput8 powrprof ncrypt normaliz wldap32 msimg32 shcore
    synchronization mswsock combase msvcrt d2d1 dwrite dcomp mfplat mfreadwrite xaudio2_9
    cabinet""".split()
)


def importacoes(dados: bytes) -> list[str] | None:
    """Nomes das DLLs na tabela de importação de um PE (None se não for PE)."""
    try:
        pe = struct.unpack_from("<I", dados, 0x3C)[0]
        if dados[pe : pe + 4] != b"PE\0\0":
            return None
        nsec = struct.unpack_from("<H", dados, pe + 6)[0]
        tam_opc = struct.unpack_from("<H", dados, pe + 20)[0]
        opc = pe + 24
        pe32mais = struct.unpack_from("<H", dados, opc)[0] == 0x20B
        rva_imp = struct.unpack_from("<I", dados, opc + (112 if pe32mais else 96) + 8)[0]
        secoes = []
        for i in range(nsec):
            vsize, va, rsize, rptr = struct.unpack_from("<IIII", dados, opc + tam_opc + i * 40 + 8)
            secoes.append((va, max(vsize, rsize), rptr))

        def deslocamento(rva: int) -> int | None:
            for va, tam, rptr in secoes:
                if va <= rva < va + tam:
                    return rva - va + rptr
            return None

        nomes, pos = [], deslocamento(rva_imp)
        while pos is not None:
            desc = struct.unpack_from("<IIIII", dados, pos)
            if desc[3] == 0:
                break
            inicio = deslocamento(desc[3])
            nomes.append(dados[inicio : dados.index(b"\0", inicio)].decode(errors="replace"))
            pos += 20
        return nomes
    except (struct.error, ValueError):
        return None


def externas(nomes: list[str]) -> list[str]:
    return [
        n
        for n in nomes
        if n.lower().removesuffix(".dll") not in DO_SISTEMA
        and not n.lower().startswith(("api-ms-", "ext-ms-", "vcruntime", "msvcp", "ucrtbase"))
    ]


def mostrar_binario(nome: str, dados: bytes) -> None:
    imp = importacoes(dados)
    if imp is None:
        print(f"  {nome}: não é um PE")
    else:
        print(f"  {nome}: importa {externas(imp) or 'só DLLs do Windows'}")


def avaliar(caminho: str) -> None:
    print(f"== {caminho}")
    if not caminho.lower().endswith(".zip"):
        with open(caminho, "rb") as f:
            mostrar_binario(caminho, f.read())
        return
    with zipfile.ZipFile(caminho) as z:
        nomes = [n for n in z.namelist() if not n.endswith("/")]
        print(f"  {len(nomes)} arquivos; raiz: {sorted({n.split('/')[0] for n in nomes})}")
        for n in nomes:
            if re.search(r"\.(asi|dll|exe|bat|cmd|ps1|luau)$", n, re.I):
                print(f"   - {n}")
        for n in nomes:
            if re.search(r"\.(asi|dll)$", n, re.I) and z.getinfo(n).file_size < 64_000_000:
                mostrar_binario(n, z.read(n))
        for n in nomes:
            if re.search(r"(readme|install|leia)[^/]*\.(md|txt)$", n, re.I):
                print(f"  -- {n} (onde instalar):")
                texto = z.read(n).decode("utf-8", "replace")
                linhas = [
                    l.strip()
                    for l in texto.splitlines()
                    if re.search(r"\bmods\b|plugins|ViceHook|Kerosene|VISE|beside|next to|copy|xinput|winmm", l, re.I)
                ]
                for l in linhas[:15]:
                    print(f"     {l[:180]}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arquivo in sys.argv[1:]:
        avaliar(arquivo)

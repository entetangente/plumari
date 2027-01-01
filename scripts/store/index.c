/* Writes resources.pri, the index in which Windows finds the right size of a picture. Does the work of
 * makepri.exe, which does not run under Wine, with the library of the same SDK (mrmsupport.dll).
 * index.exe <name of the package> <folder of the package> <list> ; the list has lines "file|resource|qualifiers". */
#define COBJMACROS
#include <stdio.h>
#include <windows.h>
#include <objbase.h>
#include <msxml6.h>
typedef struct { void *p; } H;
typedef HRESULT (WINAPI *New)(PCWSTR, PCWSTR, int, PCWSTR, H *);
typedef HRESULT (WINAPI *Add)(H, PCWSTR, PCWSTR, PCWSTR);
typedef HRESULT (WINAPI *Out)(H, int, int, PCWSTR);
/* Wine cannot check XML against a schema and reports an error instead. The configuration comes from the
 * library itself, so the check is left out. */
static HRESULT (WINAPI *make0)(REFCLSID, IUnknown *, DWORD, REFIID, void **);
static HRESULT WINAPI put(IXMLDOMDocument3 *d, VARIANT v) { return S_OK; }
static HRESULT WINAPI val(IXMLDOMDocument3 *d, IXMLDOMParseError **e) { return IXMLDOMDocument3_get_parseError(d, e); }
static HRESULT WINAPI node(IXMLDOMDocument3 *d, IXMLDOMNode *n, IXMLDOMParseError **e) { return IXMLDOMDocument3_get_parseError(d, e); }
static HRESULT WINAPI make1(REFCLSID c, IUnknown *o, DWORD x, REFIID i, void **p) {
  HRESULT r = make0(c, o, x, i, p);
  IXMLDOMDocument3 *d;
  if (SUCCEEDED(r) && SUCCEEDED(IUnknown_QueryInterface((IUnknown *)*p, &IID_IXMLDOMDocument3, (void **)&d))) {
    DWORD old;
    VirtualProtect(d->lpVtbl, sizeof *d->lpVtbl, PAGE_READWRITE, &old);
    d->lpVtbl->putref_schemas = put, d->lpVtbl->validate = val, d->lpVtbl->validateNode = node;
    IXMLDOMDocument3_Release(d);
  }
  return r;
}
static void hook(HMODULE m) {
  BYTE *b = (BYTE *)m;
  IMAGE_NT_HEADERS *h = (void *)(b + ((IMAGE_DOS_HEADER *)b)->e_lfanew);
  IMAGE_IMPORT_DESCRIPTOR *d = (void *)(b + h->OptionalHeader.DataDirectory[1].VirtualAddress);
  make0 = (void *)GetProcAddress(GetModuleHandleW(L"ole32.dll"), "CoCreateInstance");
  for (; d->Name; d++)
    for (void **f = (void **)(b + d->FirstThunk); *f; f++)
      if (*f == (void *)make0) { DWORD old; VirtualProtect(f, 8, PAGE_READWRITE, &old); *f = (void *)make1; }
}
int wmain(int n, wchar_t **a) {
  CoInitializeEx(0, 0);
  HMODULE m = LoadLibraryW(L"mrmsupport.dll");
  if (n < 4 || !m) return printf("no mrmsupport.dll\n"), 1;
  hook(m);
  New make = (New)(void *)GetProcAddress(m, "MrmCreateResourceIndexer");
  Add add = (Add)(void *)GetProcAddress(m, "MrmIndexFile");
  Out out = (Out)(void *)GetProcAddress(m, "MrmCreateResourceFile");
  H h = {0};
  HRESULT r = make(a[1], a[2], 0x010A0000, L"language-de_scale-200", &h);
  if (FAILED(r)) return printf("indexer 0x%08lx\n", r), 1;
  FILE *f = _wfopen(a[3], L"r");
  wchar_t line[1024];
  while (f && fgetws(line, 1024, f)) {
    wchar_t *res = wcschr(line, L'|'), *q = res ? wcschr(res + 1, L'|') : 0;
    if (!q) continue;
    *res++ = 0, *q++ = 0, q[wcscspn(q, L"\r\n")] = 0;
    r = add(h, res, line, q);
    if (FAILED(r)) return printf("%ls 0x%08lx\n", line, r), 1;
  }
  r = out(h, 0, 0, a[2]);
  if (FAILED(r)) return printf("file 0x%08lx\n", r), 1;
  return printf("resources.pri written\n"), 0;
}

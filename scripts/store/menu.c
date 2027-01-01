/*
 * "Open with plumari" in the right-click menu of the Explorer, for the version from the Microsoft Store. In
 * Windows 11 only a package can put an entry into the first menu, and only through such a library. Windows loads
 * it into a process of its own (see AppxManifest.xml), not into the Explorer, and it does nothing but name the
 * entry and start plumari with the marked files.
 */
#define COBJMACROS
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <shobjidl.h>
#include <shlwapi.h>

/* A command line may have 32767 characters. What does not fit goes into a further start, plumari puts them together. */
#define LINE 32000

static LONG used;
static HINSTANCE self;

/* The program lies beside this library. */
static BOOL program(WCHAR *out, DWORD size) {
  DWORD n = GetModuleFileNameW(self, out, size);
  if (!n || n >= size) return FALSE;
  WCHAR *name = wcsrchr(out, L'\\');
  if (!name || (size_t)(name - out) + 13 > size) return FALSE;
  lstrcpyW(name + 1, L"plumari.exe");
  return TRUE;
}

static BOOL start(const WCHAR *exe, WCHAR *line) {
  STARTUPINFOW si = {.cb = sizeof si};
  PROCESS_INFORMATION pi;
  if (!CreateProcessW(exe, line, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) return FALSE;
  /* Otherwise the window could stay behind the Explorer. */
  AllowSetForegroundWindow(pi.dwProcessId);
  CloseHandle(pi.hThread);
  CloseHandle(pi.hProcess);
  return TRUE;
}

typedef struct {
  IExplorerCommand base;
  LONG refs;
} Command;

static HRESULT WINAPI c_query(IExplorerCommand *me, REFIID iid, void **out) {
  if (!out) return E_POINTER;
  *out = NULL;
  if (!IsEqualIID(iid, &IID_IUnknown) && !IsEqualIID(iid, &IID_IExplorerCommand)) return E_NOINTERFACE;
  IExplorerCommand_AddRef(me);
  *out = me;
  return S_OK;
}
static ULONG WINAPI c_add(IExplorerCommand *me) { return InterlockedIncrement(&((Command *)me)->refs); }
static ULONG WINAPI c_release(IExplorerCommand *me) {
  ULONG n = InterlockedDecrement(&((Command *)me)->refs);
  if (!n) {
    HeapFree(GetProcessHeap(), 0, me);
    InterlockedDecrement(&used);
  }
  return n;
}
static HRESULT WINAPI c_title(IExplorerCommand *me, IShellItemArray *items, LPWSTR *out) {
  BOOL german = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_GERMAN;
  return SHStrDupW(german ? L"Mit " TITLE L" \u00f6ffnen" : L"Open with " TITLE, out);
}
static HRESULT WINAPI c_icon(IExplorerCommand *me, IShellItemArray *items, LPWSTR *out) {
  WCHAR exe[2048];
  *out = NULL;
  if (!program(exe, 2040)) return E_FAIL;
  lstrcatW(exe, L",0");
  return SHStrDupW(exe, out);
}
static HRESULT WINAPI c_tip(IExplorerCommand *me, IShellItemArray *items, LPWSTR *out) {
  *out = NULL;
  return E_NOTIMPL;
}
static HRESULT WINAPI c_name(IExplorerCommand *me, GUID *out) {
  *out = GUID_NULL;
  return S_OK;
}
static HRESULT WINAPI c_state(IExplorerCommand *me, IShellItemArray *items, BOOL slow, EXPCMDSTATE *out) {
  *out = ECS_ENABLED;
  return S_OK;
}
static HRESULT WINAPI c_invoke(IExplorerCommand *me, IShellItemArray *items, IBindCtx *ctx) {
  WCHAR exe[2048];
  DWORD count = 0;
  if (!items) return S_OK;
  if (!program(exe, 2048)) return E_FAIL;
  HRESULT hr = IShellItemArray_GetCount(items, &count);
  if (FAILED(hr)) return hr;
  WCHAR *line = HeapAlloc(GetProcessHeap(), 0, (LINE + 1) * sizeof(WCHAR));
  if (!line) return E_OUTOFMEMORY;
  int empty = wsprintfW(line, L"\"plumari.exe\""), n = empty;
  for (DWORD i = 0; i < count; i++) {
    IShellItem *item;
    WCHAR *path;
    if (FAILED(IShellItemArray_GetItemAt(items, i, &item))) continue;
    /* What has no path, such as a file on a phone, cannot be handed over. */
    if (SUCCEEDED(IShellItem_GetDisplayName(item, SIGDN_FILESYSPATH, &path))) {
      int len = lstrlenW(path);
      if (n > empty && n + len + 3 > LINE) {
        if (!start(exe, line)) hr = HRESULT_FROM_WIN32(GetLastError());
        line[n = empty] = 0;
      }
      if (n + len + 3 <= LINE) {
        /* A name cannot contain a quotation mark, and the path of a file does not end with a backslash. */
        lstrcpyW(line + n, L" \"");
        lstrcpyW(line + n + 2, path);
        lstrcpyW(line + n + 2 + len, L"\"");
        n += len + 3;
      }
      CoTaskMemFree(path);
    }
    IShellItem_Release(item);
  }
  if (n > empty && !start(exe, line)) hr = HRESULT_FROM_WIN32(GetLastError());
  HeapFree(GetProcessHeap(), 0, line);
  return hr;
}
static HRESULT WINAPI c_flags(IExplorerCommand *me, EXPCMDFLAGS *out) {
  *out = ECF_DEFAULT;
  return S_OK;
}
static HRESULT WINAPI c_sub(IExplorerCommand *me, IEnumExplorerCommand **out) {
  *out = NULL;
  return E_NOTIMPL;
}
static IExplorerCommandVtbl c_table = {c_query, c_add, c_release, c_title, c_icon, c_tip, c_name, c_state, c_invoke, c_flags, c_sub};

/* The factory is never freed, so it does not count. */
static HRESULT WINAPI f_query(IClassFactory *me, REFIID iid, void **out) {
  if (!out) return E_POINTER;
  *out = IsEqualIID(iid, &IID_IUnknown) || IsEqualIID(iid, &IID_IClassFactory) ? me : NULL;
  return *out ? S_OK : E_NOINTERFACE;
}
static ULONG WINAPI f_add(IClassFactory *me) { return 2; }
static ULONG WINAPI f_release(IClassFactory *me) { return 1; }
static HRESULT WINAPI f_create(IClassFactory *me, IUnknown *outer, REFIID iid, void **out) {
  if (!out) return E_POINTER;
  *out = NULL;
  if (outer) return CLASS_E_NOAGGREGATION;
  Command *c = HeapAlloc(GetProcessHeap(), 0, sizeof *c);
  if (!c) return E_OUTOFMEMORY;
  c->base.lpVtbl = &c_table;
  c->refs = 1;
  InterlockedIncrement(&used);
  HRESULT hr = c_query(&c->base, iid, out);
  c_release(&c->base);
  return hr;
}
static HRESULT WINAPI f_lock(IClassFactory *me, BOOL on) {
  on ? InterlockedIncrement(&used) : InterlockedDecrement(&used);
  return S_OK;
}
static IClassFactoryVtbl f_table = {f_query, f_add, f_release, f_create, f_lock};
static IClassFactory factory = {&f_table};

/* Only the manifest names this library, and it has one class: the id needs no check. It differs for the test package. */
STDAPI DllGetClassObject(REFCLSID id, REFIID iid, void **out) { return f_query(&factory, iid, out); }
STDAPI DllCanUnloadNow(void) { return used ? S_FALSE : S_OK; }
BOOL WINAPI DllMain(HINSTANCE dll, DWORD why, LPVOID reserved) {
  if (why == DLL_PROCESS_ATTACH) {
    self = dll;
    DisableThreadLibraryCalls(dll);
  }
  return TRUE;
}

import { useState, useRef } from "react";
import JsBarcode from "jsbarcode";

const API_BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function uploadProductImage(file: File): Promise<string> {
  const token = localStorage.getItem("auth_token");
  const res = await fetch(`${API_BASE}/api/storage/uploads/request-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
  });
  if (!res.ok) throw new Error("Upload URL olishda xato");
  const { uploadURL, objectPath } = await res.json();
  const put = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
  if (!put.ok) throw new Error("Fayl yuklashda xato");
  return `${API_BASE}/api/storage${objectPath}`;
}

function ProductImageUpload({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      onChange(url);
    } catch {
      alert("Rasm yuklashda xato yuz berdi");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">Mahsulot rasmi</label>
      <div className="flex items-center gap-3">
        <div className="h-20 w-20 rounded-xl border border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
          {value ? (
            <img src={value} alt="product" className="h-full w-full object-contain" />
          ) : (
            <Package className="h-8 w-8 text-muted-foreground/30" />
          )}
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-muted transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Yuklanmoqda..." : value ? "Rasmni o'zgartirish" : "Rasm yuklash"}
          </button>
          {value && (
            <button type="button" onClick={() => onChange("")} className="text-xs text-red-500 hover:text-red-600 text-left">
              Rasmni o'chirish
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
    </div>
  );
}
import { useAuth } from "@/lib/auth-context";
import { useListProducts, useCreateProduct, useListBrands } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListProductsQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Package, Edit, Trash2, Printer, Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle, ChevronLeft, ChevronRight, Pencil, Check, X as XIcon, FileText } from "lucide-react";
import { exportToExcel, exportToPdf } from "@/lib/export";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const RATE_KEY = "usd_rate";
const DEFAULT_RATE = 12700;

function useExchangeRate() {
  const [rate, setRateState] = useState<number>(() => {
    const saved = localStorage.getItem(RATE_KEY);
    return saved ? parseFloat(saved) : DEFAULT_RATE;
  });
  function setRate(val: number) {
    setRateState(val);
    localStorage.setItem(RATE_KEY, String(val));
  }
  return { rate, setRate };
}

function ExchangeRateEditor({ rate, setRate }: { rate: number; setRate: (r: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(rate));

  function save() {
    const val = parseFloat(draft);
    if (!isNaN(val) && val > 0) { setRate(val); }
    setEditing(false);
  }
  function cancel() { setDraft(String(rate)); setEditing(false); }

  if (editing) {
    return (
      <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5">
        <span className="text-xs font-medium text-blue-700 whitespace-nowrap">1 $ =</span>
        <Input
          autoFocus
          type="number"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") cancel(); }}
          className="h-7 w-28 text-sm border-blue-300 focus:border-blue-500 px-2"
        />
        <span className="text-xs font-medium text-blue-700">so'm</span>
        <button onClick={save} className="text-green-600 hover:text-green-700 p-0.5"><Check className="h-4 w-4" /></button>
        <button onClick={cancel} className="text-red-500 hover:text-red-600 p-0.5"><XIcon className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <button
      onClick={() => { setDraft(String(rate)); setEditing(true); }}
      className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg px-3 py-1.5 transition-colors group"
      title="USD kursini o'zgartirish"
    >
      <span className="text-sm font-bold text-blue-700">$</span>
      <span className="text-xs text-blue-600">1 = {rate.toLocaleString()} so'm</span>
      <Pencil className="h-3 w-3 text-blue-400 group-hover:text-blue-600 ml-0.5" />
    </button>
  );
}

// ---- CSV parse helper ----
function parseCsv(text: string): string[][] {
  return text.trim().split("\n").map(line =>
    line.split(",").map(cell => cell.trim().replace(/^"|"$/g, "").trim())
  );
}

function downloadTemplate() {
  const headers = "nom,sku,brend,kategoriya,birlik,quti_olchami,chakana_narx,ulgurji_narx,valyuta";
  const example1 = "Coca Cola 0.5L,4607034573421,Coca-Cola,Ichimliklar,shisha,24,5000,4000,UZS";
  const example2 = "Shakar 1kg,,Uzbek Sugar,Oziq-ovqat,kg,1,8000,7000,UZS";
  const example3 = "Motor Oil 5W-40,,,Moylash,litr,1,8.50,7.00,USD";
  const csv = [headers, example1, example2, example3].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "mahsulotlar_shablon.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function CsvImportDialog({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [status, setStatus] = useState<"idle" | "preview" | "importing" | "done">("idle");
  const [result, setResult] = useState<{ created: number; skipped: number; errors: { row: number; message: string }[] } | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { logout } = useAuth();

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const lines = parseCsv(text);
        if (lines.length < 2) { setError("Fayl bo'sh yoki noto'g'ri format"); return; }
        const header = lines[0];
        const parsed = lines.slice(1).filter(r => r.some(c => c)).map(r => ({
          name: r[0] || "",
          sku: r[1] || "",
          brand: r[2] || "",
          category: r[3] || "",
          unit: r[4] || "dona",
          packSize: parseInt(r[5]) || 1,
          unitPrice: parseFloat(r[6]) || 0,
          wholesalePrice: parseFloat(r[7]) || 0,
          currency: (r[8] || "UZS").trim().toUpperCase() === "USD" ? "USD" : "UZS",
        }));
        setRows(parsed);
        setStatus("preview");
      } catch {
        setError("CSV faylni o'qishda xato yuz berdi");
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  async function handleImport() {
    setStatus("importing");
    const token = localStorage.getItem("auth_token");
    try {
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          toast({ title: "Sessiya tugagan", description: "Qayta tizimga kirasiz...", variant: "destructive" });
          setTimeout(() => logout(), 1200);
          return;
        }
        setError(data?.message || `Server xatosi (${res.status}). Qayta urinib ko'ring.`);
        setStatus("preview");
        return;
      }
      const safeResult = { created: data.created ?? 0, skipped: data.skipped ?? 0, errors: data.errors ?? [] };
      setResult(safeResult);
      setStatus("done");
      if (safeResult.created > 0) {
        onImported();
        toast({ title: `${safeResult.created} ta mahsulot qo'shildi`, description: safeResult.skipped > 0 ? `${safeResult.skipped} ta o'tkazib yuborildi` : undefined });
      }
    } catch {
      setError("Server xatosi. Qayta urinib ko'ring.");
      setStatus("preview");
    }
  }

  function handleClose(v: boolean) {
    if (!v) {
      setRows([]); setStatus("idle"); setResult(null); setError("");
      if (fileRef.current) fileRef.current.value = "";
    }
    setOpen(v);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Upload className="h-4 w-4" />
          CSV yuklash
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Ommaviy mahsulot yuklash (CSV)
          </DialogTitle>
        </DialogHeader>

        {status === "idle" && (
          <div className="space-y-4">
            <div className="rounded-lg bg-muted/50 p-4 text-sm space-y-2">
              <p className="font-medium">Qanday ishlaydi:</p>
              <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                <li>Quyidagi shablonni yuklab oling (Excel yoki Google Sheets bilan oching)</li>
                <li>Mahsulotlaringizni to'ldiring (SKU bo'sh bo'lsa avtomatik yaratiladi)</li>
                <li>CSV formatida saqlang va bu yerga yuklang</li>
              </ol>
            </div>
            <Button variant="outline" className="w-full gap-2" onClick={downloadTemplate}>
              <Download className="h-4 w-4" />
              Shablon yuklab olish (CSV)
            </Button>
            <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
              <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground mb-3">CSV faylni tanlang</p>
              <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" id="csv-upload" />
              <Button variant="outline" onClick={() => fileRef.current?.click()}>Fayl tanlash</Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}

        {status === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{rows.length} ta mahsulot topildi — ko'rib chiqing:</p>
              <Button variant="ghost" size="sm" onClick={() => { setStatus("idle"); setRows([]); if (fileRef.current) fileRef.current.value = ""; }}>
                Boshqasini yuklash
              </Button>
            </div>
            <div className="rounded-lg border overflow-x-auto max-h-64">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Nom</th>
                    <th className="px-3 py-2 text-left">Brend</th>
                    <th className="px-3 py-2 text-left">SKU</th>
                    <th className="px-3 py-2 text-left">Birlik</th>
                    <th className="px-3 py-2 text-right">Chakana</th>
                    <th className="px-3 py-2 text-right">Ulgurji</th>
                    <th className="px-3 py-2 text-center">Valyuta</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className={!r.name || !r.brand ? "bg-red-50 dark:bg-red-950/20" : ""}>
                      <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-1.5 font-medium">{r.name || <span className="text-destructive">bo'sh!</span>}</td>
                      <td className="px-3 py-1.5">{r.brand || <span className="text-destructive">bo'sh!</span>}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{r.sku || <span className="text-amber-500">avtomatik</span>}</td>
                      <td className="px-3 py-1.5">{r.unit}</td>
                      <td className="px-3 py-1.5 text-right">{r.unitPrice.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right">{r.wholesalePrice.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-center">
                        {r.currency === "USD"
                          ? <span className="text-blue-600 font-bold">$ USD</span>
                          : <span className="text-muted-foreground">so'm</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 50 && <p className="text-xs text-muted-foreground text-center">... va yana {rows.length - 50} ta</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => handleClose(false)}>Bekor qilish</Button>
              <Button onClick={handleImport} className="gap-2">
                <Upload className="h-4 w-4" />
                {rows.length} ta mahsulot yuklash
              </Button>
            </DialogFooter>
          </div>
        )}

        {status === "importing" && (
          <div className="py-12 text-center space-y-3">
            <div className="h-12 w-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground">Yuklanmoqda... iltimos kuting</p>
          </div>
        )}

        {status === "done" && result && (
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 p-4 text-center">
                <CheckCircle2 className="h-8 w-8 text-green-600 mx-auto mb-1" />
                <p className="text-2xl font-bold text-green-700">{result.created}</p>
                <p className="text-sm text-green-600">Qo'shildi</p>
              </div>
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 p-4 text-center">
                <AlertCircle className="h-8 w-8 text-amber-600 mx-auto mb-1" />
                <p className="text-2xl font-bold text-amber-700">{result.skipped}</p>
                <p className="text-sm text-amber-600">O'tkazib yuborildi (mavjud SKU)</p>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-sm font-medium text-destructive mb-2">{result.errors.length} ta xato:</p>
                <ul className="text-xs space-y-1 text-muted-foreground">
                  {result.errors.slice(0, 5).map((e, i) => (
                    <li key={i}>{e.row}-qator: {e.message}</li>
                  ))}
                </ul>
              </div>
            )}
            <DialogFooter>
              <Button onClick={() => handleClose(false)}>Yopish</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function printBarcodeLabel(product: {
  name: string;
  sku: string;
  unit: string;
  packSize?: number;
  brandName?: string;
  wholesalePrice?: number;
}) {
  // Build SVG barcode via JsBarcode
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("xmlns", svgNS);
  try {
    JsBarcode(svg, product.sku, {
      format: "CODE128",
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 14,
      margin: 8,
      background: "#ffffff",
      lineColor: "#000000",
    });
  } catch {
    alert("Barcode generatsiya qilishda xatolik: " + product.sku);
    return;
  }
  const svgStr = new XMLSerializer().serializeToString(svg);
  const packInfo = (product.packSize ?? 1) > 1
    ? `<div class="pack">${product.packSize} ${product.unit}/quti</div>`
    : "";
  const priceLabel = product.currency === "USD"
    ? `$${Number(product.wholesalePrice).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `${Number(product.wholesalePrice).toLocaleString()} so'm`;
  const priceInfo = product.wholesalePrice
    ? `<div class="price">${priceLabel}</div>`
    : "";

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Barcode: ${product.sku}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Arial', sans-serif;
      background: #fff;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 8px;
    }
    .label {
      border: 1px solid #ccc;
      border-radius: 4px;
      padding: 8px 10px;
      width: 220px;
      text-align: center;
      page-break-inside: avoid;
    }
    .brand { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #888; }
    .name { font-size: 12px; font-weight: bold; margin: 2px 0 4px; line-height: 1.2; }
    .barcode svg { max-width: 100%; height: auto; }
    .pack { font-size: 10px; color: #555; margin-top: 2px; }
    .price { font-size: 13px; font-weight: bold; color: #1a1a1a; margin-top: 2px; }
    @media print {
      body { padding: 4px; }
      .label { border: 1px solid #999; }
    }
  </style>
</head>
<body>
  <div class="label">
    <div class="brand">${product.brandName ?? ""}</div>
    <div class="name">${product.name}</div>
    <div class="barcode">${svgStr}</div>
    ${packInfo}
    ${priceInfo}
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=400,height=350");
  if (!win) { alert("Pop-up bloklangan. Ruxsat bering."); return; }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 400);
}


export default function AdminProducts() {
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [deleteProduct, setDeleteProduct] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const { rate, setRate } = useExchangeRate();
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const PAGE_SIZE = 100;
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: productsData, isLoading } = useListProducts({ search, page: String(page), limit: String(PAGE_SIZE) } as any);
  const { data: brands } = useListBrands();

  const products = (productsData as any)?.products ?? [];
  const total = (productsData as any)?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function handleImported() {
    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
  }

  async function fetchAllProducts(): Promise<any[]> {
    const token = localStorage.getItem("auth_token");
    const res = await fetch(`/api/products?limit=5000`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    return data?.products ?? [];
  }

  async function handleExcelExport() {
    setExporting("excel");
    try {
      const all = await fetchAllProducts();
      const dateStr = new Date().toISOString().slice(0, 10);
      exportToExcel(`mahsulotlar_${dateStr}`, [{
        name: "Mahsulotlar",
        headers: ["Nomi", "SKU", "Brend", "Kategoriya", "Birlik", "Quti olchami", "Chakana narx", "Ulgurji narx", "Valyuta", "Holat"],
        rows: all.map(p => [
          p.name, p.sku, p.brandName ?? "", p.category ?? "", p.unit ?? "dona",
          p.packSize ?? 1, p.unitPrice ?? 0, p.wholesalePrice ?? 0, p.currency ?? "UZS",
          p.isActive ? "Faol" : "Nofaol",
        ]),
      }]);
    } catch {
      toast({ title: "Export xatosi", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  }

  async function handlePdfExport() {
    setExporting("pdf");
    try {
      const all = await fetchAllProducts();
      const dateStr = new Date().toISOString().slice(0, 10);
      exportToPdf(`mahsulotlar_${dateStr}`, "Mahsulotlar ro'yxati", [{
        headers: ["Nomi", "SKU", "Brend", "Kategoriya", "Birlik", "Narx", "Valyuta", "Holat"],
        rows: all.map(p => [
          p.name, p.sku, p.brandName ?? "", p.category ?? "", p.unit ?? "dona",
          p.unitPrice ?? 0, p.currency ?? "UZS", p.isActive ? "Faol" : "Nofaol",
        ]),
      }]);
    } catch {
      toast({ title: "Export xatosi", variant: "destructive" });
    } finally {
      setExporting(null);
    }
  }

  async function handleDelete() {
    if (!deleteProduct) return;
    setIsDeleting(true);
    const token = localStorage.getItem("auth_token");
    try {
      const res = await fetch(`/api/products/${deleteProduct.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        toast({ title: `"${deleteProduct.name}" o'chirildi` });
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        setDeleteProduct(null);
      } else {
        const data = await res.json();
        toast({ title: "Xato", description: data.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Server xatosi", variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Mahsulotlar</h1>
          <p className="text-muted-foreground">Mahsulot katalogingiz va narxlaringizni boshqaring.</p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
          <ExchangeRateEditor rate={rate} setRate={setRate} />
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Qidirish..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9 bg-card border-none shadow-sm"
            />
          </div>
          <Button variant="outline" size="sm" onClick={handleExcelExport} disabled={!!exporting} className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0">
            <FileSpreadsheet className="h-4 w-4" />
            {exporting === "excel" ? "..." : "Excel"}
          </Button>
          <Button variant="outline" size="sm" onClick={handlePdfExport} disabled={!!exporting} className="gap-1.5 border-red-300 text-red-700 hover:bg-red-50 shrink-0">
            <FileText className="h-4 w-4" />
            {exporting === "pdf" ? "..." : "PDF"}
          </Button>
          <CsvImportDialog onImported={handleImported} />
          <CreateProductDialog
            brands={brands as any[] ?? []}
            open={isCreateOpen}
            onOpenChange={setIsCreateOpen}
          />
        </div>
      </div>

      <Card className="border-none shadow-lg shadow-black/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
              <tr>
                <th className="px-6 py-4">Mahsulot</th>
                <th className="px-6 py-4">Brend va SKU</th>
                <th className="px-6 py-4">Narx (Chakana/Ulgurji)</th>
                <th className="px-6 py-4">Qadoq</th>
                <th className="px-6 py-4">Zaxira</th>
                <th className="px-6 py-4">Holat</th>
                <th className="px-6 py-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">Yuklanmoqda...</td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                    <Package className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Mahsulotlar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                products.map((product: any) => (
                  <tr key={product.id} className="hover:bg-muted/30 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-foreground">{product.name}</div>
                      <div className="text-xs text-muted-foreground">{product.category || "Kategoriyasiz"}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-primary">{product.brandName}</div>
                      <div className="font-mono text-xs text-muted-foreground">{product.sku}</div>
                    </td>
                    <td className="px-6 py-4 min-w-[160px]">
                      {product.currency === "USD" ? (
                        <>
                          <div className="flex items-baseline gap-1">
                            <span className="font-semibold text-blue-700">
                              ${Number(product.unitPrice).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span className="text-xs text-muted-foreground">/ {product.unit}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            ≈ {Math.round(Number(product.unitPrice) * rate).toLocaleString()} so'm
                          </div>
                          <div className="mt-0.5 flex items-baseline gap-1">
                            <span className="text-sm font-medium text-emerald-600">
                              ${Number(product.wholesalePrice).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span className="text-xs text-muted-foreground">ulgurji</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            ≈ {Math.round(Number(product.wholesalePrice) * rate).toLocaleString()} so'm
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-baseline gap-1">
                            <span className="font-semibold text-foreground">
                              {Number(product.unitPrice).toLocaleString()} so'm
                            </span>
                            <span className="text-xs text-muted-foreground">/ {product.unit}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            ≈ ${(Number(product.unitPrice) / rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <div className="mt-0.5 flex items-baseline gap-1">
                            <span className="text-sm font-medium text-emerald-600">
                              {Number(product.wholesalePrice).toLocaleString()} so'm
                            </span>
                            <span className="text-xs text-muted-foreground">ulgurji</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            ≈ ${(Number(product.wholesalePrice) / rate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {(product.packSize ?? 1) > 1 ? (
                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                          {product.packSize} {product.unit}/quti
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`font-medium ${product.stockQuantity <= product.minStockLevel ? "text-red-500" : "text-foreground"}`}>
                        {product.stockQuantity}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {product.isActive ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">Faol</Badge>
                      ) : (
                        <Badge variant="outline" className="bg-slate-50 text-slate-600">Nofaol</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted"
                          title="Shtrix-kod chop etish"
                          onClick={() => printBarcodeLabel({
                            name: product.name,
                            sku: product.sku,
                            unit: product.unit,
                            packSize: product.packSize,
                            brandName: product.brandName,
                            wholesalePrice: product.wholesalePrice,
                          })}
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:bg-primary/10" onClick={() => setEditProduct(product)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => setDeleteProduct(product)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-1">
          <p className="text-sm text-muted-foreground">
            Jami <span className="font-semibold text-foreground">{total}</span> mahsulot —{" "}
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} ko'rsatilmoqda
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="gap-1"
            >
              <ChevronLeft className="h-4 w-4" /> Oldingi
            </Button>
            <span className="text-sm font-medium px-2">{page} / {totalPages}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="gap-1"
            >
              Keyingi <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      {total > 0 && totalPages === 1 && (
        <p className="text-sm text-muted-foreground px-1">Jami <span className="font-semibold text-foreground">{total}</span> mahsulot</p>
      )}

      {/* Edit Dialog */}
      {editProduct && (
        <EditProductDialog
          product={editProduct}
          brands={(brands as any[]) ?? []}
          onClose={() => setEditProduct(null)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
            setEditProduct(null);
          }}
        />
      )}

      {/* Delete Confirm Dialog */}
      <Dialog open={!!deleteProduct} onOpenChange={(v) => { if (!v) setDeleteProduct(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" /> Mahsulotni o'chirish
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">"{deleteProduct?.name}"</span> mahsulotini o'chirishni tasdiqlaysizmi?
            </p>
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-xs text-destructive space-y-1">
              <p className="font-semibold">⚠️ Ogohlantirish:</p>
              <p>• Mahsulot barcha buyurtmalardan olib tashlanadi</p>
              <p>• Ombordagi qoldiq o'chiriladi</p>
              <p>• Bu amalni qaytarib bo'lmaydi</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteProduct(null)} disabled={isDeleting}>Bekor qilish</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? "O'chirilmoqda..." : "Ha, o'chirish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditProductDialog({
  product,
  brands,
  onClose,
  onSaved,
}: {
  product: any;
  brands: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(product.name || "");
  const [sku, setSku] = useState(product.sku || "");
  const [brandId, setBrandId] = useState(String(product.brandId || ""));
  const [unitPrice, setUnitPrice] = useState(String(product.unitPrice || ""));
  const [wholesalePrice, setWholesalePrice] = useState(String(product.wholesalePrice || ""));
  const [unit, setUnit] = useState(product.unit || "dona");
  const [packSize, setPackSize] = useState(String(product.packSize || "1"));
  const [category, setCategory] = useState(product.category || "");
  const [isActive, setIsActive] = useState(product.isActive ?? true);
  const [currency, setCurrency] = useState(product.currency || "UZS");
  const [imageUrl, setImageUrl] = useState(product.imageUrl || "");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    const token = localStorage.getItem("auth_token");
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name, sku, brandId: parseInt(brandId), unitPrice: parseFloat(unitPrice),
          wholesalePrice: parseFloat(wholesalePrice), unit, packSize: parseInt(packSize) || 1,
          category, isActive, minStockLevel: product.minStockLevel ?? 10, currency,
          imageUrl: imageUrl || null,
        }),
      });
      if (res.ok) {
        toast({ title: "Mahsulot yangilandi!" });
        onSaved();
      } else {
        const data = await res.json();
        toast({ title: "Xato", description: data.message, variant: "destructive" });
      }
    } catch {
      toast({ title: "Server xatosi", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={true} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Mahsulotni tahrirlash</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mahsulot nomi</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>SKU</Label>
              <Input required value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Brend</Label>
              <Select value={brandId} onValueChange={setBrandId}>
                <SelectTrigger><SelectValue placeholder="Brend tanlang" /></SelectTrigger>
                <SelectContent>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id.toString()}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Kategoriya</Label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ixtiyoriy" />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-3">
            <div className="space-y-2">
              <Label>Chakana narx</Label>
              <Input type="number" step="0.01" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Ulgurji narx</Label>
              <Input type="number" step="0.01" required value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Valyuta</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UZS">so'm</SelectItem>
                  <SelectItem value="USD">$ USD</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Birlik</Label>
              <Input required value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="dona, kg..." />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Quti o'lchami</Label>
              <Input type="number" min="1" value={packSize} onChange={(e) => setPackSize(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Holat</Label>
              <Select value={isActive ? "active" : "inactive"} onValueChange={(v) => setIsActive(v === "active")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Faol</SelectItem>
                  <SelectItem value="inactive">Nofaol</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <ProductImageUpload value={imageUrl} onChange={setImageUrl} />
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Bekor qilish</Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saqlanmoqda..." : "Saqlash"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateProductDialog({
  brands,
  open,
  onOpenChange,
}: {
  brands: any[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [brandId, setBrandId] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [wholesalePrice, setWholesalePrice] = useState("");
  const [unit, setUnit] = useState("dona");
  const [packSize, setPackSize] = useState("1");
  const [currency, setCurrency] = useState("UZS");
  const [imageUrl, setImageUrl] = useState("");

  const createMutation = useCreateProduct({
    mutation: {
      onSuccess: () => {
        toast({ title: "Mahsulot muvaffaqiyatli yaratildi!" });
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        onOpenChange(false);
        setName(""); setSku(""); setUnitPrice(""); setWholesalePrice(""); setPackSize("1"); setCurrency("UZS"); setImageUrl("");
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err.message, variant: "destructive" });
      },
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      data: {
        name,
        sku,
        brandId: parseInt(brandId),
        unitPrice: parseFloat(unitPrice),
        wholesalePrice: parseFloat(wholesalePrice),
        unit,
        isActive: true,
        minStockLevel: 10,
        packSize: parseInt(packSize) || 1,
        currency,
        imageUrl: imageUrl || null,
      } as any,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20">
          <Plus className="h-4 w-4 mr-2" /> Mahsulot qo'shish
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Yangi mahsulot yaratish</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mahsulot nomi</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>SKU (shtrix-kod uchun)</Label>
              <Input required value={sku} onChange={(e) => setSku(e.target.value)} placeholder="masalan: PRD-001" />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Brend</Label>
            <Select value={brandId} onValueChange={setBrandId} required>
              <SelectTrigger>
                <SelectValue placeholder="Brendni tanlang" />
              </SelectTrigger>
              <SelectContent>
                {brands.map((b) => (
                  <SelectItem key={b.id} value={b.id.toString()}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div className="space-y-2">
              <Label>Chakana narx</Label>
              <Input type="number" step="0.01" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Ulgurji narx</Label>
              <Input type="number" step="0.01" required value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Valyuta</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UZS">so'm</SelectItem>
                  <SelectItem value="USD">$ USD</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Birlik</Label>
              <Input required value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="dona, kg, litr..." />
            </div>
          </div>

          <div className="space-y-2">
            <Label>
              Quti o'lchami{" "}
              <span className="font-normal text-muted-foreground">(bir qutida nechta {unit || "dona"})</span>
            </Label>
            <Input
              type="number"
              min="1"
              value={packSize}
              onChange={(e) => setPackSize(e.target.value)}
              placeholder="1"
            />
            {parseInt(packSize) > 1 && (
              <p className="text-xs text-muted-foreground">
                Skaner rejimida quti soni ko'paytiriladi: 1 quti = {packSize} {unit || "dona"}
              </p>
            )}
          </div>

          <ProductImageUpload value={imageUrl} onChange={setImageUrl} />
          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Bekor qilish</Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Saqlanmoqda..." : "Mahsulot yaratish"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

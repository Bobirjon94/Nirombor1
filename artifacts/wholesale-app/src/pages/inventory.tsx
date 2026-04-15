import { useState, useRef, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { useListInventory, useUpdateInventory, useListStockMovements } from "@workspace/api-client-react";
import { getListInventoryQueryKey, getListStockMovementsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import {
  AlertTriangle, Boxes, History, Package, ScanBarcode,
  ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Search, X, FileSpreadsheet, FileText,
  BarChart2, TrendingUp, TrendingDown, Layers, Filter
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportToExcel, exportToPdf } from "@/lib/export";

const API_BASE = "/api";
const getHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
});

type ScannedProduct = {
  id: number;
  name: string;
  sku: string;
  unit: string;
  packSize: number;
  currentStock: number;
  minStockLevel: number;
  isLowStock: boolean;
};

type ScanResult = {
  productName: string;
  sku: string;
  unit: string;
  packSize: number;
  previousStock: number;
  addedUnits: number;
  newStock: number;
  mode: "in" | "out";
};

export default function Inventory() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [activeTab, setActiveTab] = useState("all");
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Scan mode state
  const [scanMode, setScanMode] = useState<"in" | "out">("in");
  const [scanInput, setScanInput] = useState("");
  const [scanLoading, setScanLoading] = useState(false);
  const [scannedProduct, setScannedProduct] = useState<ScannedProduct | null>(null);
  const [scanError, setScanError] = useState("");
  const [boxes, setBoxes] = useState(0);
  const [units, setUnits] = useState(0);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [manualSearch, setManualSearch] = useState("");

  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const [counterparty, setCounterparty] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState<"all" | "in" | "out" | "adjustment">("all");

  // Search: input (typed) vs committed (applied on button/Enter)
  const [inventorySearchInput, setInventorySearchInput] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [brandFilter, setBrandFilter] = useState("all");
  const [stockStatusFilter, setStockStatusFilter] = useState("all");
  const [movementsSearchInput, setMovementsSearchInput] = useState("");
  const [movementsSearch, setMovementsSearch] = useState("");
  const [summarySearchInput, setSummarySearchInput] = useState("");
  const [summarySearch, setSummarySearch] = useState("");

  // Per-product kirim/chiqim summary
  const [summaryData, setSummaryData] = useState<any[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: inventoryData, isLoading: inventoryLoading } = useListInventory({ lowStock: activeTab === "low" ? true : undefined });
  const inventory = (inventoryData as any)?.items ?? (Array.isArray(inventoryData) ? inventoryData : []);

  const { data: movementsData, isLoading: movementsLoading } = useListStockMovements({});
  const movements = (movementsData as any)?.movements ?? (Array.isArray(movementsData) ? movementsData : []);

  const updateMutation = useUpdateInventory({
    mutation: {
      onSuccess: () => {
        toast({ title: "Zaxira muvaffaqiyatli yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListInventoryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListStockMovementsQueryKey() });
        setIsDialogOpen(false);
      },
    },
  });

  const handleAdjustSubmit = () => {
    if (!selectedItem) return;
    updateMutation.mutate({
      id: selectedItem.productId,
      data: { quantity: Number(adjustQty), reason: adjustReason || "Qo'lda sozlash" },
    });
  };

  const openAdjustDialog = (item: any) => {
    setSelectedItem(item);
    setAdjustQty(item.quantity);
    setAdjustReason("");
    setIsDialogOpen(true);
  };

  // Auto-focus scan input when scan tab is active
  useEffect(() => {
    if (activeTab === "scan") {
      setTimeout(() => scanInputRef.current?.focus(), 100);
    }
    if (activeTab === "summary" && summaryData.length === 0) {
      setSummaryLoading(true);
      fetch(`${API_BASE}/inventory/summary`, { headers: getHeaders() })
        .then(r => r.json())
        .then(d => setSummaryData(Array.isArray(d) ? d : []))
        .catch(() => setSummaryData([]))
        .finally(() => setSummaryLoading(false));
    }
  }, [activeTab]);

  const lookupSku = useCallback(async (sku: string) => {
    const trimmed = sku.trim();
    if (!trimmed) return;
    setScanLoading(true);
    setScanError("");
    setScannedProduct(null);
    setBoxes(0);
    setUnits(0);
    setLastResult(null);
    setShowSuccess(false);
    try {
      const res = await fetch(`${API_BASE}/inventory/scan/${encodeURIComponent(trimmed)}`, { headers: getHeaders() });
      if (!res.ok) {
        const err = await res.json();
        setScanError(err.message || "Mahsulot topilmadi");
      } else {
        const data = await res.json();
        setScannedProduct(data);
        if (data.packSize > 1) setBoxes(1); else setUnits(1);
      }
    } catch {
      setScanError("Server bilan bog'lanishda xatolik");
    } finally {
      setScanLoading(false);
      setScanInput("");
    }
  }, []);

  const handleScanKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      lookupSku(scanInput);
    }
  };

  const handleManualSearch = async () => {
    await lookupSku(manualSearch);
    setManualSearch("");
  };

  const handleSubmitScan = async () => {
    if (!scannedProduct) return;
    const totalUnits = (boxes * scannedProduct.packSize) + units;
    if (totalUnits <= 0) {
      toast({ title: "Miqdor noldan katta bo'lishi kerak", variant: "destructive" });
      return;
    }
    setSubmitLoading(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/scan`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ sku: scannedProduct.sku, mode: scanMode, units, boxes, counterparty: counterparty.trim() || undefined }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast({ title: err.message || "Xatolik yuz berdi", variant: "destructive" });
      } else {
        const result: ScanResult = await res.json();
        setLastResult(result);
        setShowSuccess(true);
        setScannedProduct(null);
        setCounterparty("");
        queryClient.invalidateQueries({ queryKey: getListInventoryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListStockMovementsQueryKey() });
        setTimeout(() => {
          setShowSuccess(false);
          setLastResult(null);
          scanInputRef.current?.focus();
        }, 2500);
      }
    } catch {
      toast({ title: "Server bilan bog'lanishda xatolik", variant: "destructive" });
    } finally {
      setSubmitLoading(false);
    }
  };

  function handleExcelExport() {
    setExporting("excel");
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      exportToExcel(`ombor_${dateStr}`, [
        {
          name: "Zaxira",
          headers: ["Mahsulot nomi", "SKU", "Birlik", "Miqdor", "Min. daraja", "Holat"],
          rows: inventory.map((item: any) => [
            item.productName ?? item.name ?? "", item.sku ?? "",
            item.unit ?? "dona", item.quantity ?? 0, item.minStockLevel ?? 0,
            (item.quantity ?? 0) <= (item.minStockLevel ?? 0) ? "Kam zaxira" : "Yetarli",
          ]),
        },
        {
          name: "Harakatlar",
          headers: ["Sana", "Mahsulot", "SKU", "Harakat", "Miqdor", "Ta'minotchi / Qabul qiluvchi", "Sabab"],
          rows: movements.map((m: any) => [
            m.createdAt ? new Date(m.createdAt).toLocaleDateString("uz-UZ") : "",
            m.productName ?? "", m.sku ?? "",
            m.type === "in" ? "Kirim" : m.type === "out" ? "Chiqim" : "Sozlash",
            m.quantity ?? 0, m.counterparty ?? "", m.reason ?? "",
          ]),
        },
      ]);
    } finally {
      setExporting(null);
    }
  }

  function handlePdfExport() {
    setExporting("pdf");
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      exportToPdf(`ombor_${dateStr}`, "Ombor zaxira hisoboti", [
        {
          heading: "Mahsulot zaxiralari",
          headers: ["Mahsulot nomi", "SKU", "Birlik", "Miqdor", "Min. daraja", "Holat"],
          rows: inventory.map((item: any) => [
            item.productName ?? item.name ?? "", item.sku ?? "",
            item.unit ?? "dona", item.quantity ?? 0, item.minStockLevel ?? 0,
            (item.quantity ?? 0) <= (item.minStockLevel ?? 0) ? "Kam zaxira" : "Yetarli",
          ]),
        },
      ]);
    } finally {
      setExporting(null);
    }
  }

  const clearScan = () => {
    setScannedProduct(null);
    setScanError("");
    setScanInput("");
    setBoxes(0);
    setUnits(0);
    setLastResult(null);
    setShowSuccess(false);
    setTimeout(() => scanInputRef.current?.focus(), 50);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display text-foreground">Omborni boshqarish</h1>
          <p className="text-muted-foreground mt-1">Mahsulot zaxira darajalarini kuzatib boring va sozlang.</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExcelExport} disabled={!!exporting} className="gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50">
              <FileSpreadsheet className="h-4 w-4" />
              {exporting === "excel" ? "..." : "Excel"}
            </Button>
            <Button variant="outline" size="sm" onClick={handlePdfExport} disabled={!!exporting} className="gap-1.5 border-red-300 text-red-700 hover:bg-red-50">
              <FileText className="h-4 w-4" />
              {exporting === "pdf" ? "..." : "PDF"}
            </Button>
          </div>
        )}
      </div>

      <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4 flex-wrap h-auto gap-1">
          <TabsTrigger value="all" className="flex items-center gap-1.5">
            <Boxes className="h-4 w-4" /> Barcha Zaxira
          </TabsTrigger>
          <TabsTrigger value="low" className="flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" /> Kam Zaxira
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="summary" className="flex items-center gap-1.5">
              <BarChart2 className="h-4 w-4" /> Kirim / Chiqim
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="scan" className="flex items-center gap-1.5">
              <ScanBarcode className="h-4 w-4" /> Skaner
            </TabsTrigger>
          )}
        </TabsList>

        {/* ─── SUMMARY TAB ─── */}
        <TabsContent value="summary" className="mt-0">
          {summaryLoading ? (
            <div className="text-center py-12 text-muted-foreground animate-pulse">Xulosa yuklanmoqda...</div>
          ) : (() => {
            const totalIn = summaryData.reduce((s, r) => s + r.totalIn, 0);
            const totalOut = summaryData.reduce((s, r) => s + r.totalOut, 0);
            const lowCount = summaryData.filter(r => r.isLowStock).length;
            const q = summarySearch.toLowerCase().trim();
            const filtered = q
              ? summaryData.filter(r =>
                  (r.productName ?? "").toLowerCase().includes(q) ||
                  (r.sku ?? "").toLowerCase().includes(q))
              : summaryData;
            return (
              <div className="space-y-5">
                {/* Summary KPI cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card className="border-none shadow-sm bg-emerald-50 dark:bg-emerald-900/20">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                        <span className="text-xs font-medium text-emerald-700">Jami kirim</span>
                      </div>
                      <div className="text-2xl font-bold text-emerald-700">+{totalIn.toLocaleString()}</div>
                      <div className="text-xs text-emerald-600/70 mt-0.5">barcha vaqt uchun</div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-blue-50 dark:bg-blue-900/20">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <TrendingDown className="h-4 w-4 text-blue-600" />
                        <span className="text-xs font-medium text-blue-700">Jami chiqim</span>
                      </div>
                      <div className="text-2xl font-bold text-blue-700">-{totalOut.toLocaleString()}</div>
                      <div className="text-xs text-blue-600/70 mt-0.5">barcha vaqt uchun</div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-violet-50 dark:bg-violet-900/20">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <Layers className="h-4 w-4 text-violet-600" />
                        <span className="text-xs font-medium text-violet-700">Mahsulot turlari</span>
                      </div>
                      <div className="text-2xl font-bold text-violet-700">{summaryData.length}</div>
                      <div className="text-xs text-violet-600/70 mt-0.5">jami pozitsiya</div>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-red-50 dark:bg-red-900/20">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <AlertTriangle className="h-4 w-4 text-red-600" />
                        <span className="text-xs font-medium text-red-700">Kam zaxira</span>
                      </div>
                      <div className="text-2xl font-bold text-red-700">{lowCount}</div>
                      <div className="text-xs text-red-600/70 mt-0.5">tovar tugab bormoqda</div>
                    </CardContent>
                  </Card>
                </div>
                {/* Search */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      placeholder="Mahsulot nomi yoki SKU..."
                      value={summarySearchInput}
                      onChange={e => setSummarySearchInput(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") setSummarySearch(summarySearchInput); if (e.key === "Escape") { setSummarySearchInput(""); setSummarySearch(""); } }}
                      className="pl-9 pr-9"
                    />
                    {summarySearchInput && (
                      <button onClick={() => { setSummarySearchInput(""); setSummarySearch(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <Button variant="outline" className="shrink-0" onClick={() => setSummarySearch(summarySearchInput)}>
                    <Search className="h-4 w-4 mr-1.5" /> Qidirish
                  </Button>
                </div>
                {/* Per-product table */}
                <Card className="border-none shadow-md shadow-black/5 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                        <tr>
                          <th className="px-4 py-3">Mahsulot</th>
                          <th className="px-4 py-3">SKU</th>
                          <th className="px-4 py-3 text-right text-emerald-700">▼ Kirim</th>
                          <th className="px-4 py-3 text-right text-blue-700">▲ Chiqim</th>
                          <th className="px-4 py-3 text-right text-amber-700">⚙ Sozlash</th>
                          <th className="px-4 py-3 text-right">Sof o'zgarish</th>
                          <th className="px-4 py-3 text-right">Joriy zaxira</th>
                          <th className="px-4 py-3 text-center">Holat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border bg-card">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-6 py-10 text-center text-muted-foreground">
                              <Package className="h-8 w-8 mx-auto mb-2 opacity-20" />
                              <p>{q ? "Qidiruv bo'yicha natija topilmadi." : "Ma'lumot yo'q."}</p>
                            </td>
                          </tr>
                        ) : filtered.map((row: any) => {
                          const net = row.totalIn - row.totalOut + row.totalAdjustment;
                          return (
                            <tr key={row.productId} className={`hover:bg-muted/30 transition-colors ${row.isLowStock ? "bg-red-50/40 dark:bg-red-900/10" : ""}`}>
                              <td className="px-4 py-3 font-medium max-w-[180px]">
                                <div className="line-clamp-1">{row.productName}</div>
                                <div className="text-xs text-muted-foreground">{row.unit}</div>
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{row.sku}</td>
                              <td className="px-4 py-3 text-right">
                                <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-xs font-bold">
                                  +{row.totalIn.toLocaleString()}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs font-bold">
                                  -{row.totalOut.toLocaleString()}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                {row.totalAdjustment !== 0 ? (
                                  <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-xs font-bold">
                                    {row.totalAdjustment > 0 ? "+" : ""}{row.totalAdjustment.toLocaleString()}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground text-xs">—</span>
                                )}
                              </td>
                              <td className={`px-4 py-3 text-right font-bold tabular-nums ${net >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                                {net >= 0 ? "+" : ""}{net.toLocaleString()}
                              </td>
                              <td className={`px-4 py-3 text-right font-bold tabular-nums ${row.isLowStock ? "text-red-600" : "text-foreground"}`}>
                                {(row.currentStock ?? 0).toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-center">
                                {row.isLowStock ? (
                                  <Badge variant="outline" className="bg-red-100 text-red-700 border-red-200 text-xs">Kam</Badge>
                                ) : (
                                  <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs">Yaxshi</Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      {filtered.length > 0 && (
                        <tfoot className="bg-muted/30 border-t-2 border-border font-semibold text-sm">
                          <tr>
                            <td colSpan={2} className="px-4 py-3 text-muted-foreground">Jami ({filtered.length} ta)</td>
                            <td className="px-4 py-3 text-right text-emerald-700">
                              +{filtered.reduce((s: number, r: any) => s + r.totalIn, 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right text-blue-700">
                              -{filtered.reduce((s: number, r: any) => s + r.totalOut, 0).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right text-amber-700">
                              {filtered.reduce((s: number, r: any) => s + r.totalAdjustment, 0) !== 0
                                ? filtered.reduce((s: number, r: any) => s + r.totalAdjustment, 0).toLocaleString()
                                : "—"}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {(() => { const n = filtered.reduce((s: number, r: any) => s + r.totalIn - r.totalOut + r.totalAdjustment, 0); return `${n >= 0 ? "+" : ""}${n.toLocaleString()}`; })()}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {filtered.reduce((s: number, r: any) => s + (r.currentStock ?? 0), 0).toLocaleString()}
                            </td>
                            <td />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </Card>
              </div>
            );
          })()}
        </TabsContent>

        {/* ─── SCAN TAB ─── */}
        <TabsContent value="scan" className="mt-0">
          <div className="max-w-xl mx-auto space-y-4">

            {/* Mode toggle */}
            <div className="flex gap-2">
              <Button
                variant={scanMode === "in" ? "default" : "outline"}
                className={`flex-1 gap-2 text-base font-semibold h-12 ${scanMode === "in" ? "bg-emerald-600 hover:bg-emerald-700" : ""}`}
                onClick={() => { setScanMode("in"); clearScan(); }}
              >
                <ArrowDownToLine className="h-5 w-5" /> Qabul qilish
              </Button>
              <Button
                variant={scanMode === "out" ? "default" : "outline"}
                className={`flex-1 gap-2 text-base font-semibold h-12 ${scanMode === "out" ? "bg-rose-600 hover:bg-rose-700" : ""}`}
                onClick={() => { setScanMode("out"); clearScan(); }}
              >
                <ArrowUpFromLine className="h-5 w-5" /> Chiqim
              </Button>
            </div>

            {/* Hidden/auto-focus scan gun input */}
            <Card className="border-2 border-dashed border-primary/40 bg-primary/5">
              <CardContent className="pt-4 pb-4">
                <Label className="text-sm font-semibold text-muted-foreground mb-2 block">
                  Shtrix-kodni skaner qurilmasi bilan o'qing
                </Label>
                <Input
                  ref={scanInputRef}
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={handleScanKey}
                  placeholder="Skaner kutilmoqda..."
                  className="font-mono text-lg border-2 border-primary/30 focus:border-primary h-12"
                  autoComplete="off"
                  disabled={scanLoading}
                />
                <p className="text-xs text-muted-foreground mt-1.5">
                  Skaner qurilmasi barcode ni o'qiydi va avtomatik topiladi (Enter bilan to'liq)
                </p>
              </CardContent>
            </Card>

            {/* Manual search fallback */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleManualSearch()}
                  placeholder="SKU qo'lda kiriting..."
                  className="pl-9"
                />
              </div>
              <Button variant="outline" onClick={handleManualSearch} disabled={!manualSearch || scanLoading}>
                Qidirish
              </Button>
            </div>

            {/* Loading */}
            {scanLoading && (
              <div className="text-center py-6 text-muted-foreground animate-pulse">
                SKU qidirilmoqda...
              </div>
            )}

            {/* Error */}
            {scanError && (
              <Card className="border-red-200 bg-red-50 dark:bg-red-900/20">
                <CardContent className="pt-4 pb-4 flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
                  <span className="text-red-700 dark:text-red-400 font-medium">{scanError}</span>
                  <Button size="sm" variant="ghost" className="ml-auto" onClick={clearScan}>
                    <X className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Success flash */}
            {showSuccess && lastResult && (
              <Card className="border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 animate-in fade-in-0 slide-in-from-bottom-2">
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-3 mb-2">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                    <span className="font-bold text-emerald-800 dark:text-emerald-300 text-lg">
                      {lastResult.mode === "in" ? "Qabul qilindi!" : "Chiqim amalga oshirildi!"}
                    </span>
                  </div>
                  <p className="font-semibold">{lastResult.productName}</p>
                  <p className="text-sm text-muted-foreground">
                    {lastResult.mode === "in" ? "+" : "-"}{lastResult.addedUnits} {lastResult.unit} &nbsp;|&nbsp;
                    Oldingi: {lastResult.previousStock} → Yangi: {lastResult.newStock}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Found product card + quantity form */}
            {scannedProduct && !showSuccess && (
              <Card className="border-2 border-primary/20 shadow-md">
                <CardContent className="pt-5 pb-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-xl font-bold">{scannedProduct.name}</h2>
                      <p className="text-sm text-muted-foreground font-mono">{scannedProduct.sku}</p>
                      <div className="flex gap-2 mt-1.5 flex-wrap">
                        <Badge variant="outline">{scannedProduct.unit}</Badge>
                        {scannedProduct.packSize > 1 && (
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                            {scannedProduct.packSize} dona/quti
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={scannedProduct.isLowStock
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"}
                        >
                          Zaxirada: {scannedProduct.currentStock}
                        </Badge>
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={clearScan}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className={`p-3 rounded-lg text-sm font-medium ${scanMode === "in" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                    {scanMode === "in" ? "▼ Qabul rejimi — zaxiraga qo'shiladi" : "▲ Chiqim rejimi — zaxiradan ayriladi"}
                  </div>

                  {scannedProduct.packSize > 1 && (
                    <div className="space-y-1.5">
                      <Label>Quti soni <span className="text-muted-foreground font-normal">(× {scannedProduct.packSize} dona)</span></Label>
                      <Input
                        type="number"
                        min={0}
                        value={boxes}
                        onChange={(e) => setBoxes(Math.max(0, Number(e.target.value)))}
                        className="text-lg font-semibold"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label>
                      {scannedProduct.packSize > 1 ? "Qo'shimcha dona (yengulik)" : "Dona soni"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={units}
                      onChange={(e) => setUnits(Math.max(0, Number(e.target.value)))}
                      className="text-lg font-semibold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className={scanMode === "in" ? "text-emerald-700" : "text-rose-700"}>
                      {scanMode === "in" ? "Ta'minotchi (yetkazib beruvchi)" : "Qabul qiluvchi (do'kon / agent / boshqa)"}
                    </Label>
                    <Input
                      placeholder={scanMode === "in" ? "masalan: Samarqand ombori, Rahimov OOO..." : "masalan: Do'kon nomi, Agent ismi..."}
                      value={counterparty}
                      onChange={(e) => setCounterparty(e.target.value)}
                    />
                  </div>

                  {(boxes > 0 || units > 0) && (
                    <p className="text-sm text-muted-foreground bg-muted/50 rounded px-3 py-1.5">
                      Jami: <strong>{boxes * scannedProduct.packSize + units} {scannedProduct.unit}</strong>
                      {scannedProduct.packSize > 1 && boxes > 0 && (
                        <> ({boxes} quti × {scannedProduct.packSize}{units > 0 ? ` + ${units} dona` : ""})</>
                      )}
                    </p>
                  )}

                  <Button
                    className={`w-full h-12 text-base font-semibold ${scanMode === "in" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}
                    onClick={handleSubmitScan}
                    disabled={submitLoading || (boxes === 0 && units === 0)}
                  >
                    {submitLoading
                      ? "Saqlanmoqda..."
                      : scanMode === "in"
                        ? `Qabul qilish — ${boxes * scannedProduct.packSize + units} ${scannedProduct.unit}`
                        : `Chiqim — ${boxes * scannedProduct.packSize + units} ${scannedProduct.unit}`}
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* ─── STOCK LIST TABS ─── */}
        <TabsContent value={activeTab === "scan" || activeTab === "summary" ? "__never__" : activeTab} className="mt-0">
          {/* Search + Filters bar */}
          <div className="mb-3 space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Mahsulot nomi yoki SKU bo'yicha qidirish..."
                  value={inventorySearchInput}
                  onChange={(e) => setInventorySearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setInventorySearch(inventorySearchInput);
                    if (e.key === "Escape") { setInventorySearchInput(""); setInventorySearch(""); }
                  }}
                  className="pl-9 pr-9"
                />
                {inventorySearchInput && (
                  <button onClick={() => { setInventorySearchInput(""); setInventorySearch(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <Button variant="outline" className="shrink-0" onClick={() => setInventorySearch(inventorySearchInput)}>
                <Search className="h-4 w-4 mr-1.5" /> Qidirish
              </Button>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Select value={brandFilter} onValueChange={setBrandFilter}>
                <SelectTrigger className="h-8 text-xs w-[160px]">
                  <Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                  <SelectValue placeholder="Brend" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha brendlar</SelectItem>
                  {Array.from(new Set(inventory.map((i: any) => i.brandName).filter(Boolean))).sort().map((b: any) => (
                    <SelectItem key={b} value={b}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={stockStatusFilter} onValueChange={setStockStatusFilter}>
                <SelectTrigger className="h-8 text-xs w-[160px]">
                  <SelectValue placeholder="Holat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Barcha holat</SelectItem>
                  <SelectItem value="ok">Mavjud</SelectItem>
                  <SelectItem value="low">Kam zaxira</SelectItem>
                  <SelectItem value="out">Tugagan</SelectItem>
                </SelectContent>
              </Select>
              {(brandFilter !== "all" || stockStatusFilter !== "all") && (
                <Button variant="ghost" size="sm" className="h-8 text-xs px-2 text-muted-foreground hover:text-foreground" onClick={() => { setBrandFilter("all"); setStockStatusFilter("all"); }}>
                  <X className="h-3.5 w-3.5 mr-1" /> Filterni tozalash
                </Button>
              )}
            </div>
          </div>
          <Card className="border-none shadow-md shadow-black/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Mahsulot</th>
                    <th className="px-6 py-3">SKU</th>
                    <th className="px-6 py-3 text-right">Zaxirada</th>
                    {isAdmin && <th className="px-6 py-3 text-right">Minimal daraja</th>}
                    <th className="px-6 py-3 text-center">Holat</th>
                    {isAdmin && <th className="px-6 py-3 text-right">Amallar</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {inventoryLoading ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 5} className="px-6 py-8 text-center text-muted-foreground">Zaxira yuklanmoqda...</td>
                    </tr>
                  ) : (() => {
                    const q = inventorySearch.toLowerCase().trim();
                    const filtered = inventory.filter((item: any) => {
                      const matchQ = !q || (item.productName ?? "").toLowerCase().includes(q) || (item.sku ?? "").toLowerCase().includes(q);
                      const matchBrand = brandFilter === "all" || (item.brandName ?? "") === brandFilter;
                      const outOfStock = item.quantity === 0;
                      const matchStock = stockStatusFilter === "all"
                        || (stockStatusFilter === "ok" && !item.isLowStock && !outOfStock)
                        || (stockStatusFilter === "low" && item.isLowStock && !outOfStock)
                        || (stockStatusFilter === "out" && outOfStock);
                      return matchQ && matchBrand && matchStock;
                    });
                    if (filtered.length === 0) return (
                      <tr>
                        <td colSpan={isAdmin ? 7 : 5} className="px-6 py-12 text-center text-muted-foreground">
                          <Package className="h-10 w-10 mx-auto mb-3 opacity-20" />
                          <p>{q ? `"${inventorySearch}" bo'yicha natija topilmadi.` : "Zaxira mahsulotlari topilmadi."}</p>
                        </td>
                      </tr>
                    );
                    return filtered.map((item: any) => (
                      <tr key={item.id} className={`hover:bg-muted/30 transition-colors ${item.isLowStock ? "bg-red-50/50 dark:bg-red-900/10" : ""}`}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="h-9 w-9 rounded-lg border border-border bg-muted/30 flex items-center justify-center overflow-hidden shrink-0">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-contain" />
                              ) : (
                                <Package className="h-4 w-4 text-muted-foreground/40" />
                              )}
                            </div>
                            <div>
                              <p className="font-medium leading-tight">{item.productName}</p>
                              {item.brandName && <p className="text-xs text-muted-foreground">{item.brandName}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-3 font-mono text-xs text-muted-foreground">{item.sku}</td>
                        <td className={`px-6 py-3 text-right font-bold ${item.quantity === 0 ? "text-gray-400" : item.isLowStock ? "text-red-600" : "text-emerald-600"}`}>
                          {item.quantity}
                        </td>
                        {isAdmin && (
                          <td className="px-6 py-3 text-right text-muted-foreground">{item.minStockLevel}</td>
                        )}
                        <td className="px-6 py-3 text-center">
                          {item.quantity === 0 ? (
                            <Badge variant="outline" className="bg-gray-100 text-gray-500 hover:bg-gray-100 border-gray-200">Tugagan</Badge>
                          ) : item.isLowStock ? (
                            <Badge variant="destructive" className="bg-red-100 text-red-700 hover:bg-red-100 border-red-200">Kam Zaxira</Badge>
                          ) : (
                            <Badge variant="outline" className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200">Mavjud</Badge>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="px-6 py-3 text-right">
                            <Button size="sm" variant="outline" onClick={() => openAdjustDialog(item)}>
                              Sozlash
                            </Button>
                          </td>
                        )}
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ─── MOVEMENT HISTORY (admin only) ─── */}
      {activeTab !== "scan" && activeTab !== "summary" && isAdmin && (
        <div className="mt-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
            <h2 className="text-xl font-bold font-display text-foreground flex items-center gap-2 flex-1">
              <History className="h-5 w-5" /> Harakat tarixi
              {!movementsLoading && (
                <span className="text-sm font-normal text-muted-foreground ml-1">({movements.length} ta)</span>
              )}
            </h2>
            {/* Type filter */}
            <div className="flex gap-1.5 flex-wrap">
              {(["all", "in", "out", "adjustment"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setMovementTypeFilter(t)}
                  className={`px-3 py-1 text-xs rounded-full border font-medium transition-colors ${
                    movementTypeFilter === t
                      ? t === "in" ? "bg-emerald-600 text-white border-emerald-600"
                        : t === "out" ? "bg-blue-600 text-white border-blue-600"
                        : t === "adjustment" ? "bg-amber-600 text-white border-amber-600"
                        : "bg-foreground text-background border-foreground"
                      : "bg-background text-muted-foreground border-border hover:border-foreground"
                  }`}
                >
                  {t === "all" ? "Barchasi" : t === "in" ? "▼ Kirim" : t === "out" ? "▲ Chiqim" : "⚙ Sozlash"}
                </button>
              ))}
            </div>
          </div>
          {/* Movements search */}
          <div className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Mahsulot, ta'minotchi yoki qabul qiluvchi bo'yicha qidirish..."
                value={movementsSearchInput}
                onChange={(e) => setMovementsSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setMovementsSearch(movementsSearchInput);
                  if (e.key === "Escape") { setMovementsSearchInput(""); setMovementsSearch(""); }
                }}
                className="pl-9 pr-9"
              />
              {movementsSearchInput && (
                <button onClick={() => { setMovementsSearchInput(""); setMovementsSearch(""); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button variant="outline" className="shrink-0" onClick={() => setMovementsSearch(movementsSearchInput)}>
              <Search className="h-4 w-4 mr-1.5" /> Qidirish
            </Button>
          </div>
          <Card className="border-none shadow-md shadow-black/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                  <tr>
                    <th className="px-4 py-3">Sana</th>
                    <th className="px-4 py-3">Mahsulot</th>
                    <th className="px-4 py-3">Turi</th>
                    <th className="px-4 py-3 text-right">Miqdor</th>
                    <th className="px-4 py-3">Ta'minotchi / Qabul qiluvchi</th>
                    <th className="px-4 py-3">Sabab / Izoh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {movementsLoading ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Harakatlar yuklanmoqda...</td>
                    </tr>
                  ) : (() => {
                    const q = movementsSearch.toLowerCase().trim();
                    const filtered = movements
                      .filter((m: any) => movementTypeFilter === "all" || m.type === movementTypeFilter)
                      .filter((m: any) => !q || (
                        (m.productName ?? "").toLowerCase().includes(q) ||
                        (m.counterparty ?? "").toLowerCase().includes(q) ||
                        (m.reason ?? "").toLowerCase().includes(q) ||
                        (m.sku ?? "").toLowerCase().includes(q)
                      ));
                    if (filtered.length === 0) return (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                          {q || movementTypeFilter !== "all" ? "Filtr bo'yicha natija topilmadi." : "So'nggi harakatlar yo'q."}
                        </td>
                      </tr>
                    );
                    return filtered.map((movement: any) => (
                      <tr key={movement.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap text-xs">
                          {format(new Date(movement.createdAt), "dd.MM.yy HH:mm")}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium leading-tight">{movement.productName}</div>
                          {movement.sku && <div className="text-xs text-muted-foreground font-mono">{movement.sku}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={
                              movement.type === "in" ? "bg-emerald-100 text-emerald-700 border-emerald-200" :
                              movement.type === "out" ? "bg-blue-100 text-blue-700 border-blue-200" :
                              "bg-amber-100 text-amber-700 border-amber-200"
                            }
                          >
                            {movement.type === "in" ? "▼ Kirim" : movement.type === "out" ? "▲ Chiqim" : "⚙ Sozlash"}
                          </Badge>
                        </td>
                        <td className={`px-4 py-3 text-right font-bold tabular-nums ${movement.type === "out" ? "text-red-600" : "text-emerald-600"}`}>
                          {movement.type === "out" ? "-" : "+"}{movement.quantity}
                        </td>
                        <td className="px-4 py-3">
                          {movement.counterparty ? (
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${movement.type === "in" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>
                              {movement.counterparty}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground text-xs max-w-[180px] truncate" title={movement.reason ?? ""}>
                          {movement.reason || "—"}
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ─── ADJUST DIALOG ─── */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Zaxirani sozlash: {selectedItem?.productName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Yangi miqdor</Label>
              <Input
                type="number"
                value={adjustQty}
                onChange={(e) => setAdjustQty(Number(e.target.value))}
                min={0}
              />
            </div>
            <div className="space-y-2">
              <Label>Sozlash sababi</Label>
              <Input
                placeholder="masalan: Qo'lda zaxira hisoblash"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Bekor qilish</Button>
            <Button onClick={handleAdjustSubmit} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saqlanmoqda..." : "Zaxirani saqlash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

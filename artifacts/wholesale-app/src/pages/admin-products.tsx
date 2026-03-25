import { useState } from "react";
import JsBarcode from "jsbarcode";
import { useListProducts, useCreateProduct, useListBrands } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListProductsQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Package, Edit, Trash2, Printer } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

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
  const priceInfo = product.wholesalePrice
    ? `<div class="price">${Number(product.wholesalePrice).toLocaleString()} so'm</div>`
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

  const { data: productsData, isLoading } = useListProducts({ search });
  const { data: brands } = useListBrands();

  const products = (productsData as any)?.products ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Mahsulotlar</h1>
          <p className="text-muted-foreground">Mahsulot katalogingiz va narxlaringizni boshqaring.</p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Qidirish..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-card border-none shadow-sm"
            />
          </div>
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
                    <td className="px-6 py-4">
                      <div>{Number(product.unitPrice).toLocaleString()} so'm / {product.unit}</div>
                      <div className="text-emerald-600 font-medium">{Number(product.wholesalePrice).toLocaleString()} so'm</div>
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
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:bg-primary/10">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10">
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
    </div>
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

  const createMutation = useCreateProduct({
    mutation: {
      onSuccess: () => {
        toast({ title: "Mahsulot muvaffaqiyatli yaratildi!" });
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        onOpenChange(false);
        setName(""); setSku(""); setUnitPrice(""); setWholesalePrice(""); setPackSize("1");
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

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Chakana narx</Label>
              <Input type="number" step="0.01" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Ulgurji narx</Label>
              <Input type="number" step="0.01" required value={wholesalePrice} onChange={(e) => setWholesalePrice(e.target.value)} />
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

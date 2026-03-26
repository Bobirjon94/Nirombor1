import { useState, useEffect, Fragment } from "react";
import { useListOrders, useRejectOrder, approveOrder } from "@workspace/api-client-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { getListOrdersQueryKey } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Check, X, FileText, ShoppingCart, Truck, ChevronDown, ChevronUp, Package, Star, AlertTriangle, MapPin, Navigation, Pencil, Trash2, Plus, Save } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

interface RankedDriver {
  id: number;
  name: string;
  phone: string | null;
  activeCount: number;
  distanceKm: number | null;
  currentShopName: string | null;
  recommended: boolean;
}

function useAvailableDrivers(shopLat: number | null, shopLng: number | null, enabled: boolean) {
  const [drivers, setDrivers] = useState<RankedDriver[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    const token = localStorage.getItem("auth_token");
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    const params = shopLat != null && shopLng != null
      ? `?shopLat=${shopLat}&shopLng=${shopLng}`
      : "";
    fetch(`/api/drivers/available${params}`, { headers })
      .then(r => r.json())
      .then(d => setDrivers(d.drivers || []))
      .catch(() => setDrivers([]))
      .finally(() => setLoading(false));
  }, [enabled, shopLat, shopLng]);

  return { drivers, loading };
}

function useProducts() {
  const [products, setProducts] = useState<any[]>([]);
  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    fetch("/api/products?limit=500", { headers })
      .then(r => r.json())
      .then(d => setProducts(d.products || []))
      .catch(() => {});
  }, []);
  return products;
}

function formatPrice(val: number, currency: string | null | undefined, usdRate: number) {
  const cur = (currency || "UZS").toUpperCase();
  if (cur === "USD") {
    return `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(val).toLocaleString("uz-UZ")} so'm`;
}

function formatOrderTotal(val: number, usdRate: number) {
  if (val <= 0) return "0 so'm";
  if (val < 500) {
    return `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(val).toLocaleString("uz-UZ")} so'm`;
}

export default function AdminOrders() {
  const usdRate = parseInt(localStorage.getItem("usd_rate") || "12700", 10);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const { data: ordersData, isLoading } = useListOrders({ status: statusFilter as any });
  const orders = ordersData?.orders || [];

  const [approveDialogOrder, setApproveDialogOrder] = useState<any>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null);

  const [editOrder, setEditOrder] = useState<any>(null);
  const [editItems, setEditItems] = useState<any[]>([]);
  const [editNotes, setEditNotes] = useState("");
  const [editDiscount, setEditDiscount] = useState("0");
  const [productSearch, setProductSearch] = useState("");
  const [showProductPicker, setShowProductPicker] = useState(false);
  const allProducts = useProducts();

  const shopLat = approveDialogOrder?.shopLatitude ?? null;
  const shopLng = approveDialogOrder?.shopLongitude ?? null;
  const { drivers, loading: driversLoading } = useAvailableDrivers(shopLat, shopLng, !!approveDialogOrder);

  useEffect(() => {
    if (drivers.length > 0 && selectedDriverId === null) {
      const rec = drivers.find(d => d.recommended);
      if (rec) setSelectedDriverId(rec.id);
    }
  }, [drivers]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const approveMutation = useMutation({
    mutationFn: async ({ id, driverId }: { id: number; driverId?: number }) => {
      return approveOrder(id, {
        body: JSON.stringify({ driverId: driverId || null }),
        headers: { "Content-Type": "application/json" },
      });
    },
    onSuccess: () => {
      toast({ title: "Buyurtma tasdiqlandi va haydovchiga tayinlandi" });
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      setApproveDialogOrder(null);
      setSelectedDriverId(null);
    }
  });

  const rejectMutation = useRejectOrder({
    mutation: {
      onSuccess: () => {
        toast({ title: "Buyurtma rad etildi" });
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      }
    }
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`/api/orders/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Xato yuz berdi");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Buyurtma yangilandi" });
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      setEditOrder(null);
    },
    onError: (err: any) => {
      toast({ title: "Xato", description: err.message, variant: "destructive" });
    }
  });

  const handleApprove = () => {
    if (!approveDialogOrder) return;
    approveMutation.mutate({ id: approveDialogOrder.id, driverId: selectedDriverId ?? undefined });
  };

  const openApproveDialog = (order: any) => {
    setApproveDialogOrder(order);
    setSelectedDriverId(null);
  };

  const openEditDialog = (order: any) => {
    setEditOrder(order);
    setEditItems((order.items || []).map((item: any) => ({ ...item })));
    setEditNotes(order.notes || "");
    setEditDiscount(String(order.discount || 0));
    setProductSearch("");
    setShowProductPicker(false);
  };

  const handleEditSave = () => {
    if (!editOrder) return;
    editMutation.mutate({
      id: editOrder.id,
      data: {
        items: editItems.map(it => ({
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        notes: editNotes,
        discount: parseFloat(editDiscount) || 0,
      }
    });
  };

  const editSubtotal = editItems.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const editTotal = editSubtotal - (parseFloat(editDiscount) || 0);

  const filteredProducts = allProducts.filter(p =>
    productSearch.length > 1 &&
    (p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
     (p.sku || "").toLowerCase().includes(productSearch.toLowerCase()))
  ).slice(0, 8);

  const statusOptions = [
    { value: undefined, label: "Barchasi" },
    { value: "pending", label: "Kutilmoqda" },
    { value: "approved", label: "Tasdiqlangan" },
    { value: "delivered", label: "Yetkazilgan" },
    { value: "rejected", label: "Rad etilgan" },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'delivered': return 'bg-zinc-800 text-zinc-100 border-zinc-700';
      case 'rejected': case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending': return 'Kutilmoqda';
      case 'approved': return 'Tasdiqlangan';
      case 'delivered': return 'Yetkazilgan';
      case 'rejected': return 'Rad etilgan';
      case 'cancelled': return 'Bekor qilingan';
      default: return status;
    }
  };

  const getDriverBusynessColor = (count: number) => {
    if (count === 0) return "text-emerald-600";
    if (count <= 2) return "text-amber-600";
    return "text-red-600";
  };

  const selectedDriver = drivers.find(d => d.id === selectedDriverId);

  const getItemCurrency = (item: any) => item.currency || (item.unitPrice < 500 ? "USD" : "UZS");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-display">Buyurtmalar</h1>
        <p className="text-muted-foreground">Ulgurji buyurtmalarni ko'rib chiqing, tasdiqlang va haydovchi tayinlang.</p>
      </div>

      <div className="flex gap-2 pb-2 overflow-x-auto hide-scrollbar">
        {statusOptions.map((opt) => (
          <Button
            key={opt.label}
            variant={statusFilter === opt.value ? 'default' : 'outline'}
            className="rounded-full px-5 whitespace-nowrap"
            onClick={() => setStatusFilter(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>

      <Card className="border-none shadow-lg shadow-black/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
              <tr>
                <th className="px-6 py-4">Buyurtma ID</th>
                <th className="px-6 py-4">Do'kon</th>
                <th className="px-6 py-4">Sana</th>
                <th className="px-6 py-4">Jami</th>
                <th className="px-6 py-4">Holat</th>
                <th className="px-6 py-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Buyurtmalar yuklanmoqda...</td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    <ShoppingCart className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Ushbu holat bo'yicha buyurtmalar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <Fragment key={order.id}>
                    <tr className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4">
                        <button
                          className="font-mono font-medium text-primary hover:underline flex items-center gap-1"
                          onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}
                        >
                          {order.orderNumber}
                          {expandedOrder === order.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold">{order.shopName}</div>
                        {order.agentName && <div className="text-xs text-muted-foreground">Agent: {order.agentName}</div>}
                        {(order as any).shopLatitude && (
                          <div className="text-xs text-primary/70 flex items-center gap-1 mt-0.5">
                            <MapPin className="h-2.5 w-2.5" /> Manzil mavjud
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {format(new Date(order.createdAt), 'dd.MM.yyyy HH:mm')}
                      </td>
                      <td className="px-6 py-4 font-bold text-foreground">
                        {formatOrderTotal(order.total, usdRate)}
                      </td>
                      <td className="px-6 py-4">
                        <Badge variant="outline" className={`text-[10px] px-2 py-0.5 ${getStatusColor(order.status)}`}>
                          {getStatusLabel(order.status)}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {order.status === 'pending' && (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
                              onClick={() => openEditDialog(order)}
                            >
                              <Pencil className="h-3.5 w-3.5 mr-1" /> Tahrirlash
                            </Button>
                            <Button
                              size="sm"
                              className="bg-emerald-500 hover:bg-emerald-600 text-white"
                              onClick={() => openApproveDialog(order)}
                            >
                              <Check className="h-4 w-4 mr-1" /> Tasdiqlash
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-500 hover:text-red-600 hover:bg-red-50"
                              onClick={() => rejectMutation.mutate({ id: order.id, data: { reason: "Admin rad etdi" } })}
                              disabled={rejectMutation.isPending}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                        {order.status !== 'pending' && (
                          <Button size="sm" variant="ghost" className="text-primary hover:bg-primary/10"
                            onClick={() => setExpandedOrder(expandedOrder === order.id ? null : order.id)}>
                            <FileText className="h-4 w-4 mr-1" /> Tafsilotlar
                          </Button>
                        )}
                      </td>
                    </tr>
                    {expandedOrder === order.id && (
                      <tr className="bg-muted/20">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Buyurtma tarkibi</p>
                            {(order.items || []).map((item: any) => (
                              <div key={item.id} className="flex items-center justify-between py-2 border-b border-border/50 last:border-0">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 rounded bg-muted flex items-center justify-center">
                                    <Package className="h-4 w-4 text-muted-foreground/50" />
                                  </div>
                                  <div>
                                    <p className="font-medium text-sm">{item.productName}</p>
                                    <p className="text-xs text-muted-foreground font-mono">{item.sku}</p>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-semibold">
                                    {item.quantity} × {formatPrice(item.unitPrice, getItemCurrency(item), usdRate)}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {formatPrice(item.totalPrice, getItemCurrency(item), usdRate)}
                                  </p>
                                </div>
                              </div>
                            ))}
                            {(order.discount > 0) && (
                              <div className="flex justify-end pt-1">
                                <p className="text-sm text-emerald-600">Chegirma: −{formatOrderTotal(order.discount, usdRate)}</p>
                              </div>
                            )}
                            <div className="flex justify-end pt-1">
                              <p className="text-sm text-muted-foreground">Jami: <span className="font-bold text-foreground text-base">{formatOrderTotal(order.total, usdRate)}</span></p>
                            </div>
                            {order.notes && (
                              <p className="text-xs text-muted-foreground italic pt-1">Izoh: {order.notes}</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Edit Dialog ── */}
      <Dialog open={!!editOrder} onOpenChange={(o) => { if (!o) setEditOrder(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-blue-500" />
              Buyurtmani tahrirlash — <span className="font-mono text-sm text-muted-foreground">{editOrder?.orderNumber}</span>
            </DialogTitle>
          </DialogHeader>

          {editOrder && (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {/* Items list */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mahsulotlar</Label>
                {editItems.map((item, idx) => (
                  <div key={item.id ?? idx} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card">
                    <div className="h-8 w-8 rounded bg-muted flex items-center justify-center shrink-0">
                      <Package className="h-4 w-4 text-muted-foreground/50" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{item.productName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{item.sku}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatPrice(item.unitPrice, getItemCurrency(item), usdRate)} / dona
                      </span>
                      <div className="flex items-center border border-border rounded-lg overflow-hidden">
                        <button
                          className="px-2 py-1 hover:bg-muted text-muted-foreground font-bold"
                          onClick={() => {
                            if (item.quantity <= 1) {
                              setEditItems(prev => prev.filter((_, i) => i !== idx));
                            } else {
                              setEditItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: it.quantity - 1 } : it));
                            }
                          }}
                        >−</button>
                        <Input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={e => {
                            const q = parseInt(e.target.value) || 1;
                            setEditItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: q } : it));
                          }}
                          className="w-14 h-8 text-center border-0 border-x border-border rounded-none focus-visible:ring-0 px-1"
                        />
                        <button
                          className="px-2 py-1 hover:bg-muted text-muted-foreground font-bold"
                          onClick={() => setEditItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: it.quantity + 1 } : it))}
                        >+</button>
                      </div>
                      <span className="text-sm font-semibold w-24 text-right">
                        {formatPrice(item.unitPrice * item.quantity, getItemCurrency(item), usdRate)}
                      </span>
                      <button
                        className="text-red-400 hover:text-red-600 p-1"
                        onClick={() => setEditItems(prev => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Add product search */}
                <div className="relative">
                  <button
                    type="button"
                    className="flex items-center gap-2 text-sm text-primary hover:underline px-1 py-1"
                    onClick={() => setShowProductPicker(!showProductPicker)}
                  >
                    <Plus className="h-4 w-4" /> Mahsulot qo'shish
                  </button>
                  {showProductPicker && (
                    <div className="mt-1 space-y-1">
                      <Input
                        placeholder="Mahsulot nomi yoki SKU..."
                        value={productSearch}
                        onChange={e => setProductSearch(e.target.value)}
                        autoFocus
                        className="h-9"
                      />
                      {filteredProducts.length > 0 && (
                        <div className="border border-border rounded-xl bg-card shadow-md overflow-hidden">
                          {filteredProducts.map(p => (
                            <button
                              key={p.id}
                              type="button"
                              className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted text-left border-b border-border/50 last:border-0"
                              onClick={() => {
                                const existing = editItems.findIndex(it => it.productId === p.id);
                                if (existing >= 0) {
                                  setEditItems(prev => prev.map((it, i) => i === existing ? { ...it, quantity: it.quantity + 1 } : it));
                                } else {
                                  setEditItems(prev => [...prev, {
                                    productId: p.id,
                                    productName: p.name,
                                    sku: p.sku,
                                    currency: p.currency,
                                    unitPrice: parseFloat(String(p.wholesalePrice)),
                                    quantity: 1,
                                    totalPrice: parseFloat(String(p.wholesalePrice)),
                                  }]);
                                }
                                setProductSearch("");
                                setShowProductPicker(false);
                              }}
                            >
                              <div>
                                <p className="text-sm font-medium">{p.name}</p>
                                <p className="text-xs text-muted-foreground font-mono">{p.sku}</p>
                              </div>
                              <span className="text-sm font-semibold text-primary">
                                {formatPrice(parseFloat(String(p.wholesalePrice)), p.currency, usdRate)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Discount */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs mb-1.5 block">Chegirma (miqdori)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editDiscount}
                    onChange={e => setEditDiscount(e.target.value)}
                    className="h-9"
                    placeholder="0"
                  />
                </div>
                <div className="flex flex-col justify-end pb-1">
                  <div className="bg-muted/60 rounded-xl p-3 text-right">
                    {parseFloat(editDiscount) > 0 && (
                      <p className="text-xs text-muted-foreground">Jami: {formatOrderTotal(editSubtotal, usdRate)}</p>
                    )}
                    {parseFloat(editDiscount) > 0 && (
                      <p className="text-xs text-emerald-600">Chegirma: −{formatOrderTotal(parseFloat(editDiscount), usdRate)}</p>
                    )}
                    <p className="text-base font-bold">{formatOrderTotal(editTotal, usdRate)}</p>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label className="text-xs mb-1.5 block">Izoh</Label>
                <Textarea
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  placeholder="Buyurtma bo'yicha izoh..."
                  className="resize-none h-20"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOrder(null)}>Bekor qilish</Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleEditSave}
              disabled={editMutation.isPending || editItems.length === 0}
            >
              <Save className="h-4 w-4 mr-2" />
              {editMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Approve + Smart Driver Assignment Dialog ── */}
      <Dialog open={!!approveDialogOrder} onOpenChange={(o) => { if (!o) { setApproveDialogOrder(null); setSelectedDriverId(null); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-emerald-500" />
              Buyurtmani tasdiqlash
            </DialogTitle>
          </DialogHeader>

          {approveDialogOrder && (
            <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto pr-1">
              <div className="bg-muted/50 rounded-xl p-4 border border-border">
                <p className="text-sm font-mono text-muted-foreground">{approveDialogOrder.orderNumber}</p>
                <p className="font-bold text-lg">{approveDialogOrder.shopName}</p>
                <p className="text-primary font-bold text-xl">{formatOrderTotal(approveDialogOrder.total, usdRate)}</p>
                {shopLat && shopLng && (
                  <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3 text-primary" />
                    <span>Do'kon manzili tizimda mavjud — eng yaqin haydovchi tavsiya etiladi</span>
                  </div>
                )}
                {!shopLat && (
                  <div className="flex items-center gap-1 mt-1 text-xs text-amber-600">
                    <AlertTriangle className="h-3 w-3" />
                    <span>Do'kon manzili kiritilmagan — masofaga asoslanmaydi</span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-2 font-semibold">
                  <Truck className="h-4 w-4 text-primary" />
                  Haydovchi tayinlash
                </Label>

                {driversLoading ? (
                  <div className="text-sm text-muted-foreground py-4 text-center">Haydovchilar yuklanmoqda...</div>
                ) : drivers.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-4 text-center">Haydovchilar topilmadi</div>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDriverId(null)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                        selectedDriverId === null
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:border-muted-foreground/40 bg-card"
                      }`}
                    >
                      <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${selectedDriverId === null ? "bg-primary/20" : "bg-muted"}`}>
                        <Truck className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium">Haydovchi tayinlanmagan</p>
                        <p className="text-xs text-muted-foreground">Keyinroq "Yetkazib berish" sahifasidan tayinlash mumkin</p>
                      </div>
                    </button>

                    {drivers.map((driver, idx) => {
                      const isSelected = selectedDriverId === driver.id;
                      return (
                        <button
                          key={driver.id}
                          type="button"
                          onClick={() => setSelectedDriverId(driver.id)}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                            isSelected
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : driver.recommended
                                ? "border-emerald-300 bg-emerald-50/50 hover:border-emerald-400"
                                : "border-border hover:border-muted-foreground/40 bg-card"
                          }`}
                        >
                          <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 font-bold text-sm ${
                            driver.recommended ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"
                          }`}>
                            {idx + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm">{driver.name}</span>
                              {driver.recommended && (
                                <span className="flex items-center gap-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">
                                  <Star className="h-2.5 w-2.5" /> Tavsiya etiladi
                                </span>
                              )}
                              {driver.activeCount >= 3 && (
                                <span className="text-[10px] font-bold bg-red-100 text-red-600 px-1.5 py-0.5 rounded-full">Band</span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-0.5">
                              <span className={`text-xs font-medium ${getDriverBusynessColor(driver.activeCount)}`}>
                                {driver.activeCount === 0 ? "Bo'sh" : `${driver.activeCount} ta faol yetkazib berish`}
                              </span>
                              {driver.distanceKm != null && shopLat && (
                                <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                                  <Navigation className="h-3 w-3" />
                                  {driver.distanceKm === 0 ? "Eng yaqin (bo'sh)" : `~${driver.distanceKm} km`}
                                </span>
                              )}
                            </div>
                            {driver.currentShopName && (
                              <p className="text-xs text-muted-foreground/70 mt-0.5 truncate">Hozir: {driver.currentShopName}</p>
                            )}
                          </div>
                          {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedDriver && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                  <p className="text-xs text-emerald-700 font-medium">
                    ✓ <strong>{selectedDriver.name}</strong> darhol xabardor qilinadi
                    {selectedDriver.recommended && " — tizim tavsiyasi"}
                  </p>
                </div>
              )}

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-xs text-amber-700 font-medium">⚠️ Tasdiqlangandan so'ng ombordan mahsulotlar yechiladi</p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setApproveDialogOrder(null); setSelectedDriverId(null); }}>
              Bekor qilish
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={handleApprove}
              disabled={approveMutation.isPending}
            >
              <Check className="h-4 w-4 mr-2" />
              {approveMutation.isPending ? "Tasdiqlanmoqda..." : "Tasdiqlash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

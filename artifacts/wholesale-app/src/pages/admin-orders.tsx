import { useState } from "react";
import { useListOrders, useRejectOrder, useListUsers, approveOrder } from "@workspace/api-client-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { getListOrdersQueryKey } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Check, X, FileText, ShoppingCart, Truck, ChevronDown, ChevronUp, Package } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function AdminOrders() {
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const { data: ordersData, isLoading } = useListOrders({ status: statusFilter as any });
  const orders = ordersData?.orders || [];
  
  const { data: driversData } = useListUsers({ role: 'delivery' });
  const drivers = driversData?.users || [];

  const [approveDialogOrder, setApproveDialogOrder] = useState<any>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null);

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
      setSelectedDriverId("");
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

  const handleApprove = () => {
    if (!approveDialogOrder) return;
    approveMutation.mutate({ 
      id: approveDialogOrder.id,
      driverId: selectedDriverId && selectedDriverId !== "none" ? Number(selectedDriverId) : undefined
    });
  };

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

  const statusOptions = [
    { value: undefined, label: "Barchasi" },
    { value: "pending", label: "Kutilmoqda" },
    { value: "approved", label: "Tasdiqlangan" },
    { value: "delivered", label: "Yetkazilgan" },
    { value: "rejected", label: "Rad etilgan" },
  ];

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'pending': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'delivered': return 'bg-zinc-800 text-zinc-100 border-zinc-700';
      case 'rejected': case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusLabel = (status: string) => {
    switch(status) {
      case 'pending': return 'Kutilmoqda';
      case 'approved': return 'Tasdiqlangan';
      case 'delivered': return 'Yetkazilgan';
      case 'rejected': return 'Rad etilgan';
      case 'cancelled': return 'Bekor qilingan';
      default: return status;
    }
  };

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
                  <>
                    <tr key={order.id} className="hover:bg-muted/30 transition-colors">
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
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {format(new Date(order.createdAt), 'dd.MM.yyyy HH:mm')}
                      </td>
                      <td className="px-6 py-4 font-bold text-foreground">
                        {formatCurrency(order.total)}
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
                              className="bg-emerald-500 hover:bg-emerald-600 text-white"
                              onClick={() => { setApproveDialogOrder(order); setSelectedDriverId(""); }}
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
                              <X className="h-4 w-4 mr-1" /> Rad etish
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
                      <tr key={`${order.id}-expanded`} className="bg-muted/20">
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
                                  <p className="text-sm font-semibold">{item.quantity} × {formatCurrency(item.unitPrice)}</p>
                                  <p className="text-xs text-muted-foreground">{formatCurrency(item.totalPrice)}</p>
                                </div>
                              </div>
                            ))}
                            <div className="flex justify-end pt-2">
                              <div className="text-right">
                                <p className="text-sm text-muted-foreground">Jami: <span className="font-bold text-foreground text-base">{formatCurrency(order.total)}</span></p>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Approve + Assign Driver Dialog */}
      <Dialog open={!!approveDialogOrder} onOpenChange={(o) => { if (!o) { setApproveDialogOrder(null); setSelectedDriverId(""); }}}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-emerald-500" />
              Buyurtmani tasdiqlash
            </DialogTitle>
          </DialogHeader>
          
          {approveDialogOrder && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/50 rounded-xl p-4 border border-border">
                <p className="text-sm font-mono text-muted-foreground">{approveDialogOrder.orderNumber}</p>
                <p className="font-bold text-lg">{approveDialogOrder.shopName}</p>
                <p className="text-primary font-bold text-xl">{formatCurrency(approveDialogOrder.total)}</p>
              </div>
              
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-primary" />
                  Haydovchi tayinlash (ixtiyoriy)
                </Label>
                <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Haydovchini tanlang..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Haydovchi tayinlanmagan</SelectItem>
                    {drivers.map(d => (
                      <SelectItem key={d.id} value={d.id.toString()}>
                        {d.name} {d.phone ? `(${d.phone})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedDriverId && selectedDriverId !== "none" && (
                  <p className="text-xs text-emerald-600 font-medium">✓ Haydovchi darhol xabardor qilinadi</p>
                )}
                {(!selectedDriverId || selectedDriverId === "none") && (
                  <p className="text-xs text-muted-foreground">Keyinroq "Yetkazib berish" sahifasidan haydovchi tayinlash mumkin</p>
                )}
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-xs text-amber-700 font-medium">⚠️ Tasdiqlangandan so'ng ombordan mahsulotlar yechiladi</p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setApproveDialogOrder(null); setSelectedDriverId(""); }}>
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

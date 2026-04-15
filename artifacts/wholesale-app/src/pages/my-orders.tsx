import { useState } from "react";
import { useListOrders, useCancelOrder } from "@workspace/api-client-react";
import { getListOrdersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Package, XCircle, ShoppingBag, ChevronRight } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export default function MyOrders() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<any>(undefined);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const { data: ordersData, isLoading } = useListOrders({ 
    shopId: user?.shopId || undefined, 
    status: statusFilter 
  }, { query: { enabled: !!user?.shopId } });
  
  const orders = ordersData?.orders || [];

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const cancelMutation = useCancelOrder({
    mutation: {
      onSuccess: () => {
        toast({ title: "Buyurtma muvaffaqiyatli bekor qilindi" });
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
        setIsSheetOpen(false);
      }
    }
  });

  const USD_RATE = Number(localStorage.getItem("usd_rate") || "12700");

  const formatCurrency = (val: number, currency?: string) => {
    if (val === null || val === undefined) return "—";
    const cur = (currency || "").toUpperCase();
    if (cur === "UZS") return `${Math.round(val).toLocaleString("uz-UZ")} so'm`;
    if (cur === "USD") return `$${val.toFixed(2)}`;
    // fallback heuristic when currency unknown
    return val > 1000 ? `${Math.round(val).toLocaleString("uz-UZ")} so'm` : `$${val.toFixed(2)}`;
  };

  const formatCurrencyFull = (val: number, currency?: string) => {
    if (val === null || val === undefined) return "—";
    const cur = (currency || "").toUpperCase();
    if (cur === "UZS") return `${Math.round(val).toLocaleString("uz-UZ")} so'm`;
    if (cur === "USD") return `$${val.toFixed(2)} ≈ ${Math.round(val * USD_RATE).toLocaleString("uz-UZ")} so'm`;
    // fallback heuristic
    return val > 1000
      ? `${Math.round(val).toLocaleString("uz-UZ")} so'm`
      : `$${val.toFixed(2)} ≈ ${Math.round(val * USD_RATE).toLocaleString("uz-UZ")} so'm`;
  };

  // Detect dominant currency from order items for totals
  const getOrderCurrency = (order: any): string | undefined => {
    const items = order?.items || [];
    if (items.length === 0) return undefined;
    const currencies = items.map((i: any) => (i.currency || "").toUpperCase());
    const allSame = currencies.every((c: string) => c === currencies[0]);
    return allSame ? currencies[0] : undefined;
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'pending': return 'bg-amber-100 text-amber-700';
      case 'approved': return 'bg-emerald-100 text-emerald-700';
      case 'processing': return 'bg-blue-100 text-blue-700';
      case 'shipped': return 'bg-indigo-100 text-indigo-700';
      case 'delivered': return 'bg-zinc-800 text-zinc-100';
      case 'rejected': case 'cancelled': return 'bg-red-100 text-red-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const openDetails = (order: any) => {
    setSelectedOrder(order);
    setIsSheetOpen(true);
  };

  if (!user?.shopId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Store className="h-16 w-16 text-muted-foreground/20 mb-4" />
        <h2 className="text-2xl font-bold font-display text-foreground">Do'kon bog'lanmagan</h2>
        <p className="text-muted-foreground mt-2 max-w-md">Sizning hisobingiz do'kon bilan bog'lanmagan. Iltimos, administratorga murojaat qiling.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-display">Mening buyurtmalarim</h1>
        <p className="text-muted-foreground">Buyurtmalar tarixingiz va holatini kuzatib boring.</p>
      </div>

      <div className="flex gap-2 pb-2 overflow-x-auto hide-scrollbar">
        {['barchasi', 'kutilmoqda', 'tasdiqlangan', 'tayyorlanmoqda', 'yo\'lda', 'yetkazilgan', 'bekor qilingan'].map((status) => (
          <Button 
            key={status}
            variant={statusFilter === (status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'tasdiqlangan' ? 'approved' : status === 'tayyorlanmoqda' ? 'processing' : status === 'yo\'lda' ? 'shipped' : status === 'yetkazilgan' ? 'delivered' : 'cancelled') ? 'default' : 'outline'}
            className="capitalize rounded-full px-5 shadow-sm"
            onClick={() => {
              const val = status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'tasdiqlangan' ? 'approved' : status === 'tayyorlanmoqda' ? 'processing' : status === 'yo\'lda' ? 'shipped' : status === 'yetkazilgan' ? 'delivered' : 'cancelled';
              setStatusFilter(val);
            }}
          >
            {status}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-4">
          {[...Array(3)].map((_, i) => <Card key={i} className="h-24 animate-pulse bg-muted/50 border-none" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-20 bg-card rounded-2xl border border-border border-dashed">
          <ShoppingBag className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
          <h3 className="text-lg font-medium text-foreground mb-1">Buyurtmalar topilmadi</h3>
          <p className="text-muted-foreground">Ushbu holat bo'yicha sizda buyurtmalar yo'q.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {orders.map((order) => (
            <Card key={order.id} className="border-none shadow-md shadow-black/5 hover:shadow-lg transition-all cursor-pointer overflow-hidden group" onClick={() => openDetails(order)}>
              <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-2xl ${getStatusColor(order.status)}`}>
                    <Package className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono font-bold text-lg">{order.orderNumber}</span>
                      <Badge variant="outline" className={`uppercase text-[10px] px-2 py-0 border-none ${getStatusColor(order.status)}`}>
                        {order.status === 'pending' ? 'Kutilmoqda' : order.status === 'approved' ? 'Tasdiqlangan' : order.status === 'delivered' ? 'Yetkazilgan' : order.status === 'shipped' ? 'Yo\'lda' : order.status === 'processing' ? 'Tayyorlanmoqda' : order.status === 'rejected' ? 'Rad etilgan' : order.status === 'cancelled' ? 'Bekor qilingan' : order.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{format(new Date(order.createdAt), 'MMMM dd, yyyy • hh:mm a')}</p>
                  </div>
                </div>
                
                <div className="flex items-center w-full sm:w-auto justify-between sm:justify-end gap-6 sm:gap-8 border-t sm:border-t-0 border-border pt-4 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-muted-foreground mb-0.5">{order.items?.length || 0} mahsulotlar</p>
                    <p className="font-display font-bold text-xl text-primary">{formatCurrency(order.total, getOrderCurrency(order))}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="mb-6">
            <SheetTitle className="text-2xl font-display">Buyurtma tafsilotlari</SheetTitle>
            {selectedOrder && (
              <div className="flex items-center justify-between mt-2">
                <span className="font-mono text-muted-foreground">{selectedOrder.orderNumber}</span>
                <Badge className={`uppercase text-xs ${getStatusColor(selectedOrder.status)}`}>
                  {selectedOrder.status === 'pending' ? 'Kutilmoqda' : selectedOrder.status === 'approved' ? 'Tasdiqlangan' : selectedOrder.status === 'delivered' ? 'Yetkazilgan' : selectedOrder.status === 'shipped' ? 'Yo\'lda' : selectedOrder.status === 'processing' ? 'Tayyorlanmoqda' : selectedOrder.status === 'rejected' ? 'Rad etilgan' : selectedOrder.status === 'cancelled' ? 'Bekor qilingan' : selectedOrder.status}
                </Badge>
              </div>
            )}
          </SheetHeader>

          {selectedOrder && (
            <div className="space-y-8">
              <div>
                <h4 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-4">Mahsulotlar</h4>
                <div className="space-y-4">
                  {selectedOrder.items?.map((item: any) => (
                    <div key={item.id} className="flex justify-between items-center bg-muted/30 p-3 rounded-xl">
                      <div className="flex-1">
                        <p className="font-medium text-sm">{item.productName}</p>
                        <p className="text-xs text-muted-foreground font-mono">{item.sku}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">{item.quantity} x {formatCurrency(item.unitPrice, item.currency)}</p>
                        <p className="font-bold text-primary">{formatCurrency(item.totalPrice, item.currency)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-card border border-border p-4 rounded-xl space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Yig'indi</span>
                  <span>{formatCurrency(selectedOrder.subtotal, getOrderCurrency(selectedOrder))}</span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600">
                    <span>Chegirma</span>
                    <span>-{formatCurrency(selectedOrder.discount, getOrderCurrency(selectedOrder))}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg pt-2 border-t border-border mt-2">
                  <span>Jami to'lov</span>
                  <span className="text-primary">{formatCurrencyFull(selectedOrder.total, getOrderCurrency(selectedOrder))}</span>
                </div>
              </div>

              {selectedOrder.status === 'pending' && (
                <Button 
                  variant="outline" 
                  className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                  onClick={() => cancelMutation.mutate({ id: selectedOrder.id })}
                  disabled={cancelMutation.isPending}
                >
                  <XCircle className="h-4 w-4 mr-2" />
                  {cancelMutation.isPending ? "Bekor qilinmoqda..." : "Buyurtmani bekor qilish"}
                </Button>
              )}
              
              {selectedOrder.rejectionReason && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-xl">
                  <h4 className="font-semibold text-red-800 text-sm mb-1">Rad etish sababi</h4>
                  <p className="text-sm text-red-600">{selectedOrder.rejectionReason}</p>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

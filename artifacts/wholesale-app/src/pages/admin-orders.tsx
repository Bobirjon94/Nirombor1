import { useState } from "react";
import { useListOrders, useApproveOrder, useRejectOrder } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListOrdersQueryKey } from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, X, FileText, ShoppingCart } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function AdminOrders() {
  const [statusFilter, setStatusFilter] = useState<any>(undefined);
  const { data: ordersData, isLoading } = useListOrders({ status: statusFilter });
  const orders = ordersData?.orders || [];
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const approveMutation = useApproveOrder({
    mutation: {
      onSuccess: () => {
        toast({ title: "Buyurtma tasdiqlandi" });
        queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      }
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

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'pending': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'processing': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'shipped': return 'bg-indigo-100 text-indigo-700 border-indigo-200';
      case 'delivered': return 'bg-zinc-800 text-zinc-100 border-zinc-700';
      case 'rejected': case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-display">Buyurtmalar</h1>
        <p className="text-muted-foreground">Ulgurji buyurtmalarni ko'rib chiqing va boshqaring.</p>
      </div>

      <div className="flex gap-2 pb-2 overflow-x-auto hide-scrollbar">
        {['barchasi', 'kutilmoqda', 'tasdiqlangan', 'tayyorlanmoqda', 'yo\'lda', 'yetkazilgan'].map((status) => (
          <Button 
            key={status}
            variant={statusFilter === (status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'tasdiqlangan' ? 'approved' : status === 'tayyorlanmoqda' ? 'processing' : status === 'yo\'lda' ? 'shipped' : 'delivered') ? 'default' : 'outline'}
            className="capitalize rounded-full px-5"
            onClick={() => {
              const val = status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'tasdiqlangan' ? 'approved' : status === 'tayyorlanmoqda' ? 'processing' : status === 'yo\'lda' ? 'shipped' : 'delivered';
              setStatusFilter(val);
            }}
          >
            {status}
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
                  <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 font-mono font-medium">{order.orderNumber}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold">{order.shopName}</div>
                      {order.agentName && <div className="text-xs text-muted-foreground">Agent: {order.agentName}</div>}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(order.createdAt), 'MMM dd, yyyy HH:mm')}
                    </td>
                    <td className="px-6 py-4 font-bold text-foreground">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className={`uppercase text-[10px] px-2 py-0.5 ${getStatusColor(order.status)}`}>
                        {order.status === 'pending' ? 'Kutilmoqda' : order.status === 'approved' ? 'Tasdiqlangan' : order.status === 'delivered' ? 'Yetkazilgan' : order.status === 'shipped' ? 'Yo\'lda' : order.status === 'processing' ? 'Tayyorlanmoqda' : order.status === 'rejected' ? 'Rad etilgan' : order.status === 'cancelled' ? 'Bekor qilingan' : order.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {order.status === 'pending' && (
                        <div className="flex items-center justify-end gap-2">
                          <Button 
                            size="sm" 
                            className="bg-emerald-500 hover:bg-emerald-600 text-white"
                            onClick={() => approveMutation.mutate({ id: order.id })}
                            disabled={approveMutation.isPending}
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
                        <Button size="sm" variant="ghost" className="text-primary hover:bg-primary/10">
                          <FileText className="h-4 w-4 mr-1" /> Tafsilotlar
                        </Button>
                      )}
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

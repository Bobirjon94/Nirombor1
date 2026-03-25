import { useState } from "react";
import { useListDeliveries, useAssignDelivery, useUpdateDeliveryStatus, useListUsers } from "@workspace/api-client-react";
import { getListDeliveriesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Truck, MapPin, Package, Clock } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth-context";

export default function Deliveries() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState<any>(undefined);
  
  const { data: deliveriesData, isLoading } = useListDeliveries({ status: statusFilter });
  const deliveries = deliveriesData?.deliveries || [];
  
  const { data: driversData } = useListUsers({ role: 'delivery' });
  const drivers = driversData?.users || [];

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const assignMutation = useAssignDelivery({
    mutation: {
      onSuccess: () => {
        toast({ title: "Yetkazib berish muvaffaqiyatli belgilandi" });
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
      }
    }
  });

  const updateStatusMutation = useUpdateDeliveryStatus({
    mutation: {
      onSuccess: () => {
        toast({ title: "Yetkazib berish holati yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
      }
    }
  });

  const handleAssign = (deliveryId: number, driverId: string) => {
    if (!driverId || driverId === "none") return;
    assignMutation.mutate({
      id: deliveryId,
      data: { driverId: Number(driverId) }
    });
  };

  const handleStatusUpdate = (deliveryId: number, status: any) => {
    updateStatusMutation.mutate({
      id: deliveryId,
      data: { status }
    });
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'pending': return 'bg-slate-100 text-slate-700 border-slate-200';
      case 'assigned': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'in_transit': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'delivered': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'failed': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-display">Yetkazib berish</h1>
        <p className="text-muted-foreground">Buyurtmalarni yetkazib berishni boshqaring va kuzatib boring.</p>
      </div>

      <div className="flex gap-2 pb-2 overflow-x-auto hide-scrollbar">
        {['barchasi', 'kutilmoqda', 'belgilangan', 'yo\'lda', 'yetkazilgan', 'muvaffaqiyatsiz'].map((status) => (
          <Button 
            key={status}
            variant={statusFilter === (status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'belgilangan' ? 'assigned' : status === 'yo\'lda' ? 'in_transit' : status === 'yetkazilgan' ? 'delivered' : 'failed') ? 'default' : 'outline'}
            className="capitalize rounded-full px-5"
            onClick={() => {
              const val = status === 'barchasi' ? undefined : status === 'kutilmoqda' ? 'pending' : status === 'belgilangan' ? 'assigned' : status === 'yo\'lda' ? 'in_transit' : status === 'yetkazilgan' ? 'delivered' : 'failed';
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
                <th className="px-6 py-4">Buyurtma raqami</th>
                <th className="px-6 py-4">Manzil</th>
                <th className="px-6 py-4">Jadval</th>
                <th className="px-6 py-4">Holat</th>
                <th className="px-6 py-4 text-right">Haydovchi / Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Yetkazib berishlar yuklanmoqda...</td>
                </tr>
              ) : deliveries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <Truck className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Ushbu holat bo'yicha yetkazib berishlar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                deliveries.map((delivery) => (
                  <tr key={delivery.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        <span className="font-mono font-medium">{delivery.orderNumber}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold">{delivery.shopName}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="h-3 w-3" /> <span className="truncate max-w-[200px]">{delivery.shopAddress}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {delivery.scheduledAt ? (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Clock className="h-4 w-4" /> {format(new Date(delivery.scheduledAt), 'MMM dd, HH:mm')}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className={`uppercase text-[10px] px-2 py-0.5 ${getStatusColor(delivery.status)}`}>
                        {delivery.status === 'pending' ? 'Kutilmoqda' : delivery.status === 'assigned' ? 'Belgilangan' : delivery.status === 'in_transit' ? 'Yo\'lda' : delivery.status === 'delivered' ? 'Yetkazilgan' : delivery.status === 'failed' ? 'Muvaffaqiyatsiz' : delivery.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {delivery.status === 'pending' ? (
                        <Select 
                          onValueChange={(v) => handleAssign(delivery.id, v)}
                        >
                          <SelectTrigger className="w-[180px] ml-auto h-8 text-xs">
                            <SelectValue placeholder="Haydovchi belgilash" />
                          </SelectTrigger>
                          <SelectContent>
                            {drivers.map(d => (
                              <SelectItem key={d.id} value={d.id.toString()}>{d.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <div className="flex flex-col items-end gap-2">
                          <span className="font-medium text-sm flex items-center gap-1">
                            <Truck className="h-3 w-3" /> {delivery.driverName}
                          </span>
                          
                          {delivery.status === 'assigned' && (
                            <Button size="sm" variant="outline" className="h-7 text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200" onClick={() => handleStatusUpdate(delivery.id, 'in_transit')}>
                              Yo'lga chiqish
                            </Button>
                          )}
                          {delivery.status === 'in_transit' && (
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" className="h-7 text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200" onClick={() => handleStatusUpdate(delivery.id, 'delivered')}>
                                Yetkazildi
                              </Button>
                              <Button size="sm" variant="outline" className="h-7 text-xs bg-red-50 hover:bg-red-100 text-red-700 border-red-200" onClick={() => handleStatusUpdate(delivery.id, 'failed')}>
                                Muvaffaqiyatsiz
                              </Button>
                            </div>
                          )}
                        </div>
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

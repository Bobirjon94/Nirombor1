import { useListDeliveries, useUpdateDeliveryStatus } from "@workspace/api-client-react";
import { getListDeliveriesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { MapPin, Navigation, CheckCircle2, AlertCircle, Package } from "lucide-react";
import { format } from "date-fns";

export default function MyDeliveries() {
  const { user } = useAuth();
  
  const { data: deliveriesData, isLoading } = useListDeliveries({ 
    driverId: user?.id,
    status: "assigned" // We'll fetch all relevant, or just active ones
  }, { query: { enabled: !!user?.id } });
  
  // Actually let's fetch without status filter so they see history too
  const { data: allDeliveriesData } = useListDeliveries({ 
    driverId: user?.id 
  }, { query: { enabled: !!user?.id } });

  const deliveries = allDeliveriesData?.deliveries || [];
  
  // Group deliveries
  const activeDeliveries = deliveries.filter(d => d.status === 'assigned' || d.status === 'in_transit');
  const pastDeliveries = deliveries.filter(d => d.status === 'delivered' || d.status === 'failed');

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateStatusMutation = useUpdateDeliveryStatus({
    mutation: {
      onSuccess: () => {
        toast({ title: "Yetkazib berish holati yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
      }
    }
  });

  const handleUpdateStatus = (id: number, status: any) => {
    updateStatusMutation.mutate({ id, data: { status } });
  };

  if (!user || user.role !== 'delivery') return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-display">Mening yo'nalishlarim</h1>
        <p className="text-muted-foreground">Bugungi tayinlangan yetkazib berishlaringizni boshqaring.</p>
      </div>

      <div>
        <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
          <Navigation className="h-5 w-5 text-primary" /> Faol yetkazib berishlar
          <Badge className="ml-2 bg-primary/20 text-primary hover:bg-primary/20">{activeDeliveries.length}</Badge>
        </h2>
        
        {isLoading ? (
          <p className="text-muted-foreground">Yo'nalishlar yuklanmoqda...</p>
        ) : activeDeliveries.length === 0 ? (
          <Card className="border-none shadow-sm bg-card border border-dashed text-center py-12">
            <Package className="h-10 w-10 mx-auto mb-3 opacity-20" />
            <p className="text-muted-foreground">Hozirda sizga tayinlangan faol yetkazib berishlar yo'q.</p>
          </Card>
        ) : (
          <div className="grid gap-4">
            {activeDeliveries.map(delivery => (
              <Card key={delivery.id} className={`border-none shadow-md shadow-black/5 overflow-hidden relative ${delivery.status === 'in_transit' ? 'ring-2 ring-primary ring-offset-2' : ''}`}>
                <div className={`absolute top-0 left-0 w-1 h-full ${delivery.status === 'in_transit' ? 'bg-primary' : 'bg-blue-400'}`} />
                <div className="p-6">
                  <div className="flex flex-col sm:flex-row justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <Badge variant="outline" className={`uppercase ${delivery.status === 'in_transit' ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                          {delivery.status === 'assigned' ? 'Belgilangan' : delivery.status === 'in_transit' ? 'Yo\'lda' : delivery.status}
                        </Badge>
                        <span className="font-mono text-sm font-semibold text-muted-foreground">Buyurtma #{delivery.orderNumber}</span>
                      </div>
                      
                      <div>
                        <h3 className="text-xl font-bold">{delivery.shopName}</h3>
                        <div className="flex items-start gap-2 mt-2 text-muted-foreground">
                          <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                          <span className="text-sm leading-tight">{delivery.shopAddress}</span>
                        </div>
                        {(delivery as any).shopLatitude && (delivery as any).shopLongitude && (
                          <a
                            href={`https://maps.google.com/?q=${(delivery as any).shopLatitude},${(delivery as any).shopLongitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2 inline-flex items-center gap-1.5 bg-primary/10 text-primary text-sm font-semibold px-3 py-1.5 rounded-lg hover:bg-primary/20 transition-colors"
                          >
                            <MapPin className="h-4 w-4" /> Google Maps'da ochish
                          </a>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex flex-col gap-2 min-w-[150px]">
                      {delivery.status === 'assigned' && (
                        <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white" onClick={() => handleUpdateStatus(delivery.id, 'in_transit')}>
                          <Navigation className="h-4 w-4 mr-2" /> Yetkazishni boshlash
                        </Button>
                      )}
                      
                      {delivery.status === 'in_transit' && (
                        <>
                          <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => handleUpdateStatus(delivery.id, 'delivered')}>
                            <CheckCircle2 className="h-4 w-4 mr-2" /> Yetkazildi deb belgilash
                          </Button>
                          <Button variant="outline" className="w-full text-red-600 border-red-200 hover:bg-red-50" onClick={() => handleUpdateStatus(delivery.id, 'failed')}>
                            <AlertCircle className="h-4 w-4 mr-2" /> Muammo haqida xabar berish
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="pt-6">
        <h2 className="text-xl font-bold mb-4 text-muted-foreground">O'tgan yetkazib berishlar</h2>
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/30 text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Buyurtma</th>
                <th className="px-4 py-3">Do'kon</th>
                <th className="px-4 py-3">Holat</th>
                <th className="px-4 py-3 text-right">Sana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pastDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">O'tgan yetkazib berishlar yo'q.</td>
                </tr>
              ) : (
                pastDeliveries.map(d => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-mono text-xs">{d.orderNumber}</td>
                    <td className="px-4 py-3 font-medium">{d.shopName}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={`text-[10px] uppercase px-1.5 py-0 ${d.status === 'delivered' ? 'text-emerald-600 border-emerald-200' : 'text-red-600 border-red-200'}`}>
                        {d.status === 'delivered' ? 'Yetkazilgan' : d.status === 'failed' ? 'Muvaffaqiyatsiz' : d.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{format(new Date(d.updatedAt), 'MMM dd, HH:mm')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

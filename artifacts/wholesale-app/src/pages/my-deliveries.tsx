import { useState } from "react";
import { useListDeliveries, useUpdateDeliveryStatus } from "@workspace/api-client-react";
import { getListDeliveriesQueryKey } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { MapPin, Navigation, CheckCircle2, AlertCircle, Package, Map, ChevronDown, ChevronUp, ExternalLink, ShoppingCart } from "lucide-react";
import { format } from "date-fns";

function useOrderDetails(orderId: number | undefined) {
  return useQuery({
    queryKey: ["order-details", orderId],
    queryFn: async () => {
      if (!orderId) return null;
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`/api/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!orderId,
    staleTime: 60_000,
  });
}

function OrderItems({ orderId }: { orderId: number }) {
  const [open, setOpen] = useState(false);
  const { data: order, isLoading } = useOrderDetails(open ? orderId : undefined);
  const items: any[] = order?.items ?? [];

  return (
    <div className="mt-3 rounded-xl border border-border overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors bg-muted/20"
      >
        <div className="flex items-center gap-2 text-sm font-medium">
          <ShoppingCart className="h-4 w-4 text-primary" />
          <span>Buyurtma tarkibi</span>
          {order && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-1">
              {items.length} ta mahsulot
            </Badge>
          )}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="bg-card">
          {isLoading ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">Yuklanmoqda...</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">Mahsulotlar topilmadi.</p>
          ) : (
            <>
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/30 text-muted-foreground text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2">Mahsulot</th>
                    <th className="px-4 py-2 text-center">SKU</th>
                    <th className="px-4 py-2 text-center">Miqdor</th>
                    <th className="px-4 py-2 text-right">Narx</th>
                    <th className="px-4 py-2 text-right">Jami</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item: any, i: number) => (
                    <tr key={i} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-medium">{item.productName ?? "—"}</td>
                      <td className="px-4 py-2.5 text-center font-mono text-xs text-muted-foreground">{item.sku ?? "—"}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className="font-semibold">{item.quantity}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground">
                        {Number(item.unitPrice).toLocaleString()} {item.currency ?? "UZS"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {Number(item.totalPrice).toLocaleString()} {item.currency ?? "UZS"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-between items-center px-4 py-2.5 bg-muted/20 border-t border-border text-sm">
                <span className="text-muted-foreground">Jami summa</span>
                <span className="font-bold text-base">
                  {Number(order?.total ?? 0).toLocaleString()} UZS
                </span>
              </div>
              {order?.notes && (
                <div className="px-4 py-2.5 bg-amber-50 border-t border-amber-100 text-xs text-amber-800">
                  <span className="font-medium">Izoh:</span> {order.notes}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function buildOsmEmbedUrl(lat: number, lng: number) {
  const delta = 0.006;
  const minLon = (lng - delta).toFixed(6);
  const maxLon = (lng + delta).toFixed(6);
  const minLat = (lat - delta).toFixed(6);
  const maxLat = (lat + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon},${minLat},${maxLon},${maxLat}&layer=mapnik&marker=${lat},${lng}`;
}

function DeliveryMap({ lat, lng, shopName, address }: {
  lat: number | null;
  lng: number | null;
  shopName: string;
  address: string;
}) {
  const [open, setOpen] = useState(true);

  const googleMapsUrl = lat && lng
    ? `https://maps.google.com/?q=${lat},${lng}`
    : `https://maps.google.com/?q=${encodeURIComponent(shopName + " " + address)}`;

  const yandexUrl = lat && lng
    ? `https://yandex.com/maps/?pt=${lng},${lat}&z=16&l=map`
    : `https://yandex.com/maps/?text=${encodeURIComponent(shopName + " " + address)}`;

  return (
    <div className="mt-4 rounded-xl border border-border overflow-hidden bg-muted/30">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-medium">
          <Map className="h-4 w-4 text-primary" />
          <span>Yetkazish manzili xaritasi</span>
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div>
          {lat && lng ? (
            <iframe
              title={`Xarita: ${shopName}`}
              src={buildOsmEmbedUrl(lat, lng)}
              width="100%"
              height="260"
              style={{ border: 0, display: "block" }}
              loading="lazy"
              allowFullScreen
            />
          ) : (
            <div className="flex items-center justify-center h-32 text-muted-foreground text-sm bg-muted/20">
              <div className="text-center">
                <MapPin className="h-8 w-8 mx-auto mb-2 opacity-30" />
                <p>GPS koordinatalar mavjud emas</p>
                <p className="text-xs mt-1">{address}</p>
              </div>
            </div>
          )}

          <div className="flex gap-2 p-3 bg-card border-t border-border">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-3 rounded-lg transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Google Maps
            </a>
            <a
              href={yandexUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 flex items-center justify-center gap-1.5 bg-red-500 hover:bg-red-600 text-white text-sm font-medium py-2 px-3 rounded-lg transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Yandex Maps
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MyDeliveries() {
  const { user } = useAuth();

  const { data: allDeliveriesData, isLoading } = useListDeliveries(
    { driverId: user?.id },
    { query: { enabled: !!user?.id } }
  );

  const deliveries = (allDeliveriesData as any)?.deliveries || allDeliveriesData || [];

  const activeDeliveries = deliveries.filter((d: any) => d.status === "assigned" || d.status === "in_transit");
  const pastDeliveries = deliveries.filter((d: any) => d.status === "delivered" || d.status === "failed");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateStatusMutation = useUpdateDeliveryStatus({
    mutation: {
      onSuccess: () => {
        toast({ title: "Yetkazib berish holati yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
      },
    },
  });

  const handleUpdateStatus = (id: number, status: any) => {
    updateStatusMutation.mutate({ id, data: { status } });
  };

  if (!user || user.role !== "delivery") return null;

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
          <Card className="border-none shadow-sm border border-dashed text-center py-12">
            <Package className="h-10 w-10 mx-auto mb-3 opacity-20" />
            <p className="text-muted-foreground">Hozirda sizga tayinlangan faol yetkazib berishlar yo'q.</p>
          </Card>
        ) : (
          <div className="grid gap-5">
            {activeDeliveries.map((delivery: any) => (
              <Card
                key={delivery.id}
                className={`border-none shadow-md shadow-black/5 overflow-hidden relative ${delivery.status === "in_transit" ? "ring-2 ring-primary ring-offset-2" : ""}`}
              >
                <div className={`absolute top-0 left-0 w-1 h-full ${delivery.status === "in_transit" ? "bg-primary" : "bg-blue-400"}`} />

                <div className="p-5">
                  <div className="flex flex-col sm:flex-row justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <Badge
                          variant="outline"
                          className={`uppercase text-xs ${delivery.status === "in_transit" ? "bg-amber-100 text-amber-700 border-amber-200" : "bg-blue-100 text-blue-700 border-blue-200"}`}
                        >
                          {delivery.status === "assigned" ? "Belgilangan" : delivery.status === "in_transit" ? "Yo'lda" : delivery.status}
                        </Badge>
                        <span className="font-mono text-sm font-semibold text-muted-foreground">
                          Buyurtma #{delivery.orderNumber}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-bold">{delivery.shopName}</h3>
                        <div className="flex items-start gap-2 mt-1 text-muted-foreground">
                          <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                          <span className="text-sm leading-tight">{delivery.shopAddress || "Manzil ko'rsatilmagan"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 min-w-[160px]">
                      {delivery.status === "assigned" && (
                        <Button
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                          onClick={() => handleUpdateStatus(delivery.id, "in_transit")}
                          disabled={updateStatusMutation.isPending}
                        >
                          <Navigation className="h-4 w-4 mr-2" /> Yetkazishni boshlash
                        </Button>
                      )}
                      {delivery.status === "in_transit" && (
                        <>
                          <Button
                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => handleUpdateStatus(delivery.id, "delivered")}
                            disabled={updateStatusMutation.isPending}
                          >
                            <CheckCircle2 className="h-4 w-4 mr-2" /> Yetkazildi
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full text-red-600 border-red-200 hover:bg-red-50"
                            onClick={() => handleUpdateStatus(delivery.id, "failed")}
                            disabled={updateStatusMutation.isPending}
                          >
                            <AlertCircle className="h-4 w-4 mr-2" /> Muammo
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  <OrderItems orderId={delivery.orderId} />

                  <DeliveryMap
                    lat={delivery.shopLatitude ?? null}
                    lng={delivery.shopLongitude ?? null}
                    shopName={delivery.shopName}
                    address={delivery.shopAddress || ""}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="pt-4">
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
                pastDeliveries.map((d: any) => (
                  <tr key={d.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-xs">{d.orderNumber}</td>
                    <td className="px-4 py-3 font-medium">{d.shopName}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase px-1.5 py-0 ${d.status === "delivered" ? "text-emerald-600 border-emerald-200" : "text-red-600 border-red-200"}`}
                      >
                        {d.status === "delivered" ? "Yetkazilgan" : d.status === "failed" ? "Muvaffaqiyatsiz" : d.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground text-xs">
                      {format(new Date(d.updatedAt), "MMM dd, HH:mm")}
                    </td>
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

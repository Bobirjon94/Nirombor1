import { useState } from "react";
import { useListShops, useCreateShop, useUpdateShop, useListUsers, useAssignAgentToShop } from "@workspace/api-client-react";
import { getListShopsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Store, UserPlus, MapPin, ExternalLink, Edit } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

function parseGoogleMapsUrl(url: string): { lat: number; lng: number } | null {
  try {
    const patterns = [
      /@(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /\?q=(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /ll=(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /place\/[^/]+\/@(-?\d+\.?\d*),(-?\d+\.?\d*)/,
    ];
    for (const pattern of patterns) {
      const m = url.match(pattern);
      if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
    }
  } catch {}
  return null;
}

export default function Shops() {
  const { user } = useAuth();
  const { data: shopsData, isLoading } = useListShops({});
  const shops = (Array.isArray(shopsData) ? shopsData : (shopsData as any)?.shops || []) as any[];
  
  const { data: agentsData } = useListUsers({ role: 'agent' });
  const agents = agentsData?.users || [];

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<any>(null);
  const emptyForm = { name: "", address: "", phone: "", email: "", agentId: "", mapsUrl: "", latitude: "", longitude: "" };
  const [formData, setFormData] = useState(emptyForm);
  const [mapsUrlError, setMapsUrlError] = useState("");
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createMutation = useCreateShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Do'kon muvaffaqiyatli yaratildi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
        setIsCreateOpen(false);
        setFormData(emptyForm);
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err?.message || "Do'kon yaratishda xato yuz berdi", variant: "destructive" });
      },
    }
  });

  const updateMutation = useUpdateShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Do'kon yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
        setIsEditOpen(false);
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err?.message || "Xato yuz berdi", variant: "destructive" });
      },
    }
  });

  const assignMutation = useAssignAgentToShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Agent muvaffaqiyatli belgilandi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err?.message || "Agent belgilashda xato", variant: "destructive" });
      },
    }
  });

  const handleMapsUrlChange = (url: string) => {
    setFormData(f => ({ ...f, mapsUrl: url }));
    setMapsUrlError("");
    if (!url) return;
    const coords = parseGoogleMapsUrl(url);
    if (coords) {
      setFormData(f => ({ ...f, mapsUrl: url, latitude: coords.lat.toString(), longitude: coords.lng.toString() }));
      toast({ title: `Manzil topildi: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`, duration: 2000 });
    } else if (url.includes("maps")) {
      setMapsUrlError("Google Maps havolasidan koordinatalar olinmadi. Lat/Lng qo'lda kiriting.");
    }
  };

  const getLatLng = () => {
    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    return (!isNaN(lat) && !isNaN(lng)) ? { lat, lng } : null;
  };

  const handleCreate = () => {
    const coords = getLatLng();
    createMutation.mutate({
      data: {
        name: formData.name,
        address: formData.address,
        phone: formData.phone || undefined,
        email: formData.email || undefined,
        agentId: formData.agentId && formData.agentId !== "none" ? Number(formData.agentId) : undefined,
        latitude: coords?.lat as any,
        longitude: coords?.lng as any,
      }
    });
  };

  const openEdit = (shop: any) => {
    setEditingShop(shop);
    setFormData({
      name: shop.name,
      address: shop.address,
      phone: shop.phone || "",
      email: shop.email || "",
      agentId: shop.agentId?.toString() || "",
      mapsUrl: "",
      latitude: shop.latitude?.toString() || "",
      longitude: shop.longitude?.toString() || "",
    });
    setIsEditOpen(true);
  };

  const handleUpdate = () => {
    if (!editingShop) return;
    const coords = getLatLng();
    updateMutation.mutate({
      id: editingShop.id,
      data: {
        name: formData.name,
        address: formData.address,
        phone: formData.phone || undefined,
        email: formData.email || undefined,
        latitude: coords?.lat as any,
        longitude: coords?.lng as any,
      }
    });
  };

  const handleAssignAgent = (shopId: number, agentId: string) => {
    if (!agentId || agentId === "none") return;
    assignMutation.mutate({
      id: shopId,
      data: { agentId: Number(agentId) }
    });
  };

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

  const LocationFormSection = () => (
    <div className="space-y-3 border border-border rounded-xl p-4 bg-muted/20">
      <Label className="flex items-center gap-2 font-semibold">
        <MapPin className="h-4 w-4 text-primary" /> Google Maps manzili
      </Label>
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Google Maps havolasini joylashtiring</Label>
        <Input
          placeholder="https://maps.google.com/?q=41.299,69.240"
          value={formData.mapsUrl}
          onChange={e => handleMapsUrlChange(e.target.value)}
        />
        {mapsUrlError && <p className="text-xs text-amber-600">{mapsUrlError}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Kenglik (Lat)</Label>
          <Input
            placeholder="41.2995"
            value={formData.latitude}
            onChange={e => setFormData(f => ({ ...f, latitude: e.target.value }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Uzunlik (Lng)</Label>
          <Input
            placeholder="69.2401"
            value={formData.longitude}
            onChange={e => setFormData(f => ({ ...f, longitude: e.target.value }))}
          />
        </div>
      </div>
      {formData.latitude && formData.longitude && !isNaN(parseFloat(formData.latitude)) && !isNaN(parseFloat(formData.longitude)) && (
        <a
          href={`https://maps.google.com/?q=${formData.latitude},${formData.longitude}`}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-primary flex items-center gap-1 hover:underline"
        >
          <ExternalLink className="h-3 w-3" /> Xaritada ko'rish
        </a>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Do'konlar</h1>
          <p className="text-muted-foreground">Ulgurji mijozlaringizni boshqaring va agentlarni biriktiring.</p>
        </div>
        
        {user?.role === 'admin' && (
          <Dialog open={isCreateOpen} onOpenChange={o => { setIsCreateOpen(o); if (!o) setFormData(emptyForm); }}>
            <DialogTrigger asChild>
              <Button className="rounded-xl shadow-md"><Plus className="h-4 w-4 mr-2" /> Do'kon yaratish</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Yangi do'kon yaratish</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-1">
                <div className="space-y-2">
                  <Label>Do'kon nomi *</Label>
                  <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Manzil *</Label>
                  <Input value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Telefon</Label>
                    <Input value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Agent belgilash</Label>
                  <Select value={formData.agentId} onValueChange={v => setFormData({...formData, agentId: v})}>
                    <SelectTrigger><SelectValue placeholder="Agentni tanlang" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Agent yo'q</SelectItem>
                      {agents.map(a => (
                        <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <LocationFormSection />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Bekor qilish</Button>
                <Button onClick={handleCreate} disabled={!formData.name || !formData.address || createMutation.isPending}>
                  {createMutation.isPending ? "Yaratilmoqda..." : "Do'kon yaratish"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card className="border-none shadow-lg shadow-black/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
              <tr>
                <th className="px-6 py-4">Do'kon ma'lumotlari</th>
                <th className="px-6 py-4">Kontakt</th>
                <th className="px-6 py-4">Manzil</th>
                <th className="px-6 py-4">Samaradorlik</th>
                <th className="px-6 py-4">Holat</th>
                {user?.role === 'admin' && <th className="px-6 py-4 text-right">Agent / Tahrirlash</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Do'konlar yuklanmoqda...</td></tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    <Store className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Do'konlar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                shops.map((shop) => (
                  <tr key={shop.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-base text-foreground">{shop.name}</div>
                      <div className="text-muted-foreground truncate max-w-[200px]" title={shop.address}>{shop.address}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{shop.phone || '-'}</div>
                      <div className="text-sm text-muted-foreground">{shop.email || '-'}</div>
                    </td>
                    <td className="px-6 py-4">
                      {shop.latitude && shop.longitude ? (
                        <a
                          href={`https://maps.google.com/?q=${shop.latitude},${shop.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-primary text-xs hover:underline font-medium"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Xaritada ko'rish
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground/50 italic">Manzil kiritilmagan</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold">{formatCurrency(shop.totalRevenue)}</div>
                      <div className="text-xs text-muted-foreground">{shop.totalOrders} buyurtmalar</div>
                    </td>
                    <td className="px-6 py-4">
                      {shop.isActive ? (
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none shadow-sm">Faol</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-muted-foreground">Nofaol</Badge>
                      )}
                    </td>
                    {user?.role === 'admin' && (
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Select 
                            value={shop.agentId?.toString() || "none"} 
                            onValueChange={(v) => handleAssignAgent(shop.id, v)}
                          >
                            <SelectTrigger className="w-[150px] h-8 text-xs">
                              <SelectValue placeholder="Agent belgilash" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Agent yo'q</SelectItem>
                              {agents.map(a => (
                                <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button size="sm" variant="outline" onClick={() => openEdit(shop)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={o => { setIsEditOpen(o); if (!o) setEditingShop(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Do'konni tahrirlash: {editingShop?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-1">
            <div className="space-y-2">
              <Label>Do'kon nomi *</Label>
              <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Manzil *</Label>
              <Input value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Telefon</Label>
                <Input value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
              </div>
            </div>
            <LocationFormSection />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditOpen(false)}>Bekor qilish</Button>
            <Button onClick={handleUpdate} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

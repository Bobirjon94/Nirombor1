import { useState } from "react";
import { useListShops, useCreateShop, useUpdateShop, useListUsers, useAssignAgentToShop } from "@workspace/api-client-react";
import { getListShopsQueryKey } from "@workspace/api-client-react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Store, MapPin, ExternalLink, Edit, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

const API_BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

function parseGoogleMapsUrl(url: string): { lat: number; lng: number } | null {
  try {
    const patterns = [
      /@(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /\?q=(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /ll=(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /place\/[^/]+\/@(-?\d+\.?\d*),(-?\d+\.?\d*)/,
      /maps\/search\/(-?\d+\.?\d*)[,+](-?\d+\.?\d*)/,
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

  const { data: agentsData } = useListUsers({ role: "agent" });
  const agents = agentsData?.users || [];

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingShop, setEditingShop] = useState<any>(null);

  const emptyForm = { name: "", address: "", phone: "", email: "", agentId: "", mapsUrl: "", latitude: "", longitude: "" };
  const [formData, setFormData] = useState(emptyForm);
  const [mapsStatus, setMapsStatus] = useState<"idle" | "ok" | "error" | "resolving">("idle");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  // --- mutations ---
  const createMutation = useCreateShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Do'kon muvaffaqiyatli yaratildi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
        setIsCreateOpen(false);
        setFormData(emptyForm);
        setMapsStatus("idle");
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err?.message || "Do'kon yaratishda xato yuz berdi", variant: "destructive" });
      },
    },
  });

  const updateMutation = useUpdateShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Do'kon yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
        setIsEditOpen(false);
        setMapsStatus("idle");
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err?.message || "Xato yuz berdi", variant: "destructive" });
      },
    },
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
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const token = localStorage.getItem("auth_token");
      const res = await fetch(`${API_BASE}/api/shops/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "O'chirishda xato yuz berdi");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Do'kon o'chirildi" });
      queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
    },
    onError: (err: any) => {
      toast({ title: "Xato", description: err?.message || "O'chirishda xato yuz berdi", variant: "destructive" });
    },
  });

  // --- helpers ---
  const handleMapsUrlChange = async (url: string) => {
    setFormData(f => ({ ...f, mapsUrl: url, latitude: "", longitude: "" }));
    setMapsStatus("idle");
    if (!url || url.length < 10) return;

    // Try parsing coordinates directly first (full URLs)
    const coords = parseGoogleMapsUrl(url);
    if (coords) {
      setFormData(f => ({ ...f, mapsUrl: url, latitude: coords.lat.toString(), longitude: coords.lng.toString() }));
      setMapsStatus("ok");
      return;
    }

    // Shortened URL — resolve server-side
    if (url.includes("goo.gl") || url.includes("maps.app") || url.includes("g.co")) {
      setMapsStatus("resolving");
      try {
        const token = localStorage.getItem("auth_token");
        const resp = await fetch(`${API_BASE}/api/resolve-maps-url?url=${encodeURIComponent(url)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (resp.ok) {
          const { resolved } = await resp.json();
          const resolvedCoords = parseGoogleMapsUrl(resolved);
          if (resolvedCoords) {
            setFormData(f => ({ ...f, mapsUrl: url, latitude: resolvedCoords.lat.toString(), longitude: resolvedCoords.lng.toString() }));
            setMapsStatus("ok");
            return;
          }
        }
      } catch {}
      setMapsStatus("error");
      return;
    }

    setMapsStatus("error");
  };

  const getLatLng = () => {
    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    return !isNaN(lat) && !isNaN(lng) ? { lat, lng } : null;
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
      },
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
      mapsUrl: shop.latitude && shop.longitude
        ? `https://maps.google.com/?q=${shop.latitude},${shop.longitude}`
        : "",
      latitude: shop.latitude?.toString() || "",
      longitude: shop.longitude?.toString() || "",
    });
    setMapsStatus(shop.latitude && shop.longitude ? "ok" : "idle");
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
      },
    });
  };

  const handleDelete = (shop: any) => {
    if (!confirm(`"${shop.name}" do'konini o'chirishga ishonchingiz komilmi?\n\nBu do'konga biriktirilgan foydalanuvchilar ham uziladi.`)) return;
    deleteMutation.mutate(shop.id);
  };

  const handleAssignAgent = (shopId: number, agentId: string) => {
    if (!agentId || agentId === "none") return;
    assignMutation.mutate({ id: shopId, data: { agentId: Number(agentId) } });
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(val);

  // Shared Google Maps input section
  const MapsInput = () => (
    <div className="space-y-2">
      <Label className="flex items-center gap-2 font-semibold">
        <MapPin className="h-4 w-4 text-primary" /> Google Maps manzili
      </Label>
      <div className="relative">
        <Input
          placeholder="https://maps.google.com/?q=41.299,69.240"
          value={formData.mapsUrl}
          onChange={e => handleMapsUrlChange(e.target.value)}
          className={
            mapsStatus === "ok"
              ? "border-emerald-400 pr-9"
              : mapsStatus === "error"
              ? "border-amber-400 pr-9"
              : "pr-9"
          }
        />
        {mapsStatus === "ok" && (
          <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
        )}
        {mapsStatus === "error" && (
          <AlertCircle className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-500" />
        )}
      </div>
      {mapsStatus === "ok" && formData.latitude && formData.longitude && (
        <div className="flex items-center justify-between text-xs text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 rounded-lg px-3 py-2">
          <span>📍 {parseFloat(formData.latitude).toFixed(5)}, {parseFloat(formData.longitude).toFixed(5)}</span>
          <a
            href={`https://maps.google.com/?q=${formData.latitude},${formData.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 hover:underline font-medium"
          >
            Tekshirish <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
      {mapsStatus === "resolving" && (
        <p className="text-xs text-blue-600 flex items-center gap-1 animate-pulse">
          <AlertCircle className="h-3 w-3" />
          Havola tekshirilmoqda...
        </p>
      )}
      {mapsStatus === "error" && (
        <p className="text-xs text-amber-600 flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          Koordinatalar topilmadi. Quyidagi manzilni sinab ko'ring: Google Maps → joy → "Ulashish" → "Havolani nusxalash"
        </p>
      )}
      {mapsStatus === "idle" && (
        <p className="text-xs text-muted-foreground">
          Google Maps da do'konni toping → "Ulashish" → havolani nusxalab joylashtiring (qisqa yoki to'liq havola qabul qilinadi)
        </p>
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

        {user?.role === "admin" && (
          <Dialog
            open={isCreateOpen}
            onOpenChange={o => {
              setIsCreateOpen(o);
              if (!o) { setFormData(emptyForm); setMapsStatus("idle"); }
            }}
          >
            <DialogTrigger asChild>
              <Button className="rounded-xl shadow-md">
                <Plus className="h-4 w-4 mr-2" /> Do'kon yaratish
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Yangi do'kon yaratish</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-1">
                <div className="space-y-2">
                  <Label>Do'kon nomi *</Label>
                  <Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Masalan: City Electronics" />
                </div>
                <div className="space-y-2">
                  <Label>Manzil *</Label>
                  <Input value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} placeholder="Tuman, ko'cha, uy raqami" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Telefon</Label>
                    <Input value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} placeholder="+998901234567" />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} placeholder="shop@email.com" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Agent belgilash</Label>
                  <Select value={formData.agentId} onValueChange={v => setFormData({ ...formData, agentId: v })}>
                    <SelectTrigger><SelectValue placeholder="Agentni tanlang (ixtiyoriy)" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Agent yo'q</SelectItem>
                      {agents.map((a: any) => (
                        <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="border border-border rounded-xl p-4 bg-muted/20 space-y-3">
                  <MapsInput />
                </div>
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
                {user?.role === "admin" && <th className="px-6 py-4 text-right">Agent / Amallar</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                    Do'konlar yuklanmoqda...
                  </td>
                </tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    <Store className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Do'konlar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                shops.map((shop: any) => (
                  <tr key={shop.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-base text-foreground">{shop.name}</div>
                      <div className="text-muted-foreground truncate max-w-[200px]" title={shop.address}>
                        {shop.address}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{shop.phone || "—"}</div>
                      <div className="text-sm text-muted-foreground">{shop.email || "—"}</div>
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
                    {user?.role === "admin" && (
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Select
                            value={shop.agentId?.toString() || "none"}
                            onValueChange={v => handleAssignAgent(shop.id, v)}
                          >
                            <SelectTrigger className="w-[140px] h-8 text-xs">
                              <SelectValue placeholder="Agent belgilash" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Agent yo'q</SelectItem>
                              {agents.map((a: any) => (
                                <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => openEdit(shop)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(shop)}
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
      <Dialog
        open={isEditOpen}
        onOpenChange={o => {
          setIsEditOpen(o);
          if (!o) { setEditingShop(null); setMapsStatus("idle"); }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Do'konni tahrirlash: {editingShop?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto pr-1">
            <div className="space-y-2">
              <Label>Do'kon nomi *</Label>
              <Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Manzil *</Label>
              <Input value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Telefon</Label>
                <Input value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
              </div>
            </div>
            <div className="border border-border rounded-xl p-4 bg-muted/20 space-y-3">
              <MapsInput />
            </div>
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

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
import { Plus, Store, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

export default function Shops() {
  const { user } = useAuth();
  const { data: shopsData, isLoading } = useListShops({});
  const shops = shopsData?.shops || [];
  
  const { data: agentsData } = useListUsers({ role: 'agent' });
  const agents = agentsData?.users || [];

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [formData, setFormData] = useState({ name: "", address: "", phone: "", email: "", agentId: "" });
  
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createMutation = useCreateShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Do'kon muvaffaqiyatli yaratildi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
        setIsCreateOpen(false);
        setFormData({ name: "", address: "", phone: "", email: "", agentId: "" });
      }
    }
  });

  const assignMutation = useAssignAgentToShop({
    mutation: {
      onSuccess: () => {
        toast({ title: "Agent muvaffaqiyatli belgilandi" });
        queryClient.invalidateQueries({ queryKey: getListShopsQueryKey() });
      }
    }
  });

  const handleCreate = () => {
    createMutation.mutate({
      data: {
        name: formData.name,
        address: formData.address,
        phone: formData.phone || undefined,
        email: formData.email || undefined,
        agentId: formData.agentId ? Number(formData.agentId) : undefined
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Do'konlar</h1>
          <p className="text-muted-foreground">Ulgurji mijozlaringizni boshqaring va agentlarni biriktiring.</p>
        </div>
        
        {user?.role === 'admin' && (
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-xl shadow-md"><Plus className="h-4 w-4 mr-2" /> Do'kon yaratish</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Yangi do'kon yaratish</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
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
                    <SelectTrigger>
                      <SelectValue placeholder="Agentni tanlang" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Agent yo'q</SelectItem>
                      {agents.map(a => (
                        <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                <th className="px-6 py-4">Samaradorlik</th>
                <th className="px-6 py-4">Holat</th>
                {user?.role === 'admin' && <th className="px-6 py-4 text-right">Agent belgilash</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Do'konlar yuklanmoqda...</td>
                </tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <Store className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Do'konlar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                shops.map((shop) => (
                  <tr key={shop.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-base text-foreground">{shop.name}</div>
                      <div className="text-muted-foreground truncate max-w-[250px]" title={shop.address}>{shop.address}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{shop.phone || '-'}</div>
                      <div className="text-sm text-muted-foreground">{shop.email || '-'}</div>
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
                        <Select 
                          value={shop.agentId?.toString() || "none"} 
                          onValueChange={(v) => handleAssignAgent(shop.id, v)}
                        >
                          <SelectTrigger className="w-[180px] ml-auto h-8 text-xs">
                            <SelectValue placeholder="Agent belgilash" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Agent yo'q</SelectItem>
                            {agents.map(a => (
                              <SelectItem key={a.id} value={a.id.toString()}>{a.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                    )}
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

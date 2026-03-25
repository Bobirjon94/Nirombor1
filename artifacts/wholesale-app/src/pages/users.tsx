import { useState } from "react";
import { useListUsers, useCreateUser, useUpdateUser, useDeleteUser } from "@workspace/api-client-react";
import { getListUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Users as UsersIcon, Plus, Edit, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Users() {
  const [roleFilter, setRoleFilter] = useState<any>(undefined);
  const { data: usersData, isLoading } = useListUsers({ role: roleFilter });
  const users = usersData?.users || [];

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  
  const [formData, setFormData] = useState({ username: "", password: "", name: "", email: "", role: "shop", phone: "", isActive: true });

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createMutation = useCreateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "User created" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setIsCreateOpen(false);
        resetForm();
      }
    }
  });

  const updateMutation = useUpdateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "User updated" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setIsEditOpen(false);
      }
    }
  });

  const deleteMutation = useDeleteUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "User deleted" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      }
    }
  });

  const resetForm = () => setFormData({ username: "", password: "", name: "", email: "", role: "shop", phone: "", isActive: true });

  const handleCreate = () => {
    createMutation.mutate({
      data: {
        username: formData.username,
        password: formData.password,
        name: formData.name,
        email: formData.email,
        role: formData.role as any,
        phone: formData.phone || undefined,
      }
    });
  };

  const handleUpdate = () => {
    if (!selectedUser) return;
    updateMutation.mutate({
      id: selectedUser.id,
      data: {
        name: formData.name,
        email: formData.email,
        phone: formData.phone || undefined,
        isActive: formData.isActive
      }
    });
  };

  const openEdit = (user: any) => {
    setSelectedUser(user);
    setFormData({
      ...formData,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      isActive: user.isActive,
      role: user.role
    });
    setIsEditOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Foydalanuvchilar</h1>
          <p className="text-muted-foreground">Tizimga kirish va rollarni boshqaring.</p>
        </div>
        
        <Dialog open={isCreateOpen} onOpenChange={(o) => { setIsCreateOpen(o); if(!o) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="rounded-xl shadow-md"><Plus className="h-4 w-4 mr-2" /> Foydalanuvchi qo'shish</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Yangi foydalanuvchi yaratish</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Foydalanuvchi nomi *</Label>
                  <Input value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Parol *</Label>
                  <Input type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>To'liq ism *</Label>
                  <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Email *</Label>
                  <Input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Rol *</Label>
                  <Select value={formData.role} onValueChange={v => setFormData({...formData, role: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="agent">Savdo agenti</SelectItem>
                      <SelectItem value="shop">Do'kon foydalanuvchisi</SelectItem>
                      <SelectItem value="delivery">Yetkazib beruvchi haydovchi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Telefon</Label>
                  <Input value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Bekor qilish</Button>
              <Button onClick={handleCreate} disabled={!formData.username || !formData.password || !formData.name || !formData.email || createMutation.isPending}>
                {createMutation.isPending ? "Yaratilmoqda..." : "Foydalanuvchi yaratish"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs value={roleFilter || "all"} onValueChange={(v) => setRoleFilter(v === "all" ? undefined : v)} className="w-full">
        <TabsList>
          <TabsTrigger value="all">Barcha foydalanuvchilar</TabsTrigger>
          <TabsTrigger value="admin">Adminlar</TabsTrigger>
          <TabsTrigger value="agent">Agentlar</TabsTrigger>
          <TabsTrigger value="shop">Do'konlar</TabsTrigger>
          <TabsTrigger value="delivery">Haydovchilar</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="border-none shadow-lg shadow-black/5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
              <tr>
                <th className="px-6 py-4">Foydalanuvchi</th>
                <th className="px-6 py-4">Kontakt</th>
                <th className="px-6 py-4">Rol</th>
                <th className="px-6 py-4">Holat</th>
                <th className="px-6 py-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Foydalanuvchilar yuklanmoqda...</td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <UsersIcon className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Foydalanuvchilar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-foreground">{u.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">@{u.username}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{u.email}</div>
                      <div className="text-xs text-muted-foreground">{u.phone || '-'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className="capitalize">{u.role === 'admin' ? 'Admin' : u.role === 'agent' ? 'Agent' : u.role === 'shop' ? 'Do\'kon' : 'Haydovchi'}</Badge>
                    </td>
                    <td className="px-6 py-4">
                      {u.isActive ? (
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none shadow-sm">Faol</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-muted-foreground">Nofaol</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => openEdit(u)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => {
                          if (confirm('Ushbu foydalanuvchini o\'chirishga ishonchingiz komilmi?')) {
                            deleteMutation.mutate({ id: u.id });
                          }
                        }}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Foydalanuvchini tahrirlash</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>To'liq ism *</Label>
              <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <Input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
            </div>
            <div className="space-y-2">
              <Label>Telefon</Label>
              <Input value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
            </div>
            <div className="flex items-center justify-between mt-2 p-3 border border-border rounded-xl bg-muted/30">
              <div className="space-y-0.5">
                <Label>Faol holati</Label>
                <p className="text-xs text-muted-foreground">Foydalanuvchiga tizimga kirishga ruxsat berish</p>
              </div>
              <Switch checked={formData.isActive} onCheckedChange={c => setFormData({...formData, isActive: c})} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditOpen(false)}>Bekor qilish</Button>
            <Button onClick={handleUpdate} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saqlanmoqda..." : "O'zgarishlarni saqlash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

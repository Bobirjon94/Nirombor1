import { useState, useMemo } from "react";
import {
  useListUsers, useCreateUser, useUpdateUser, useDeleteUser, useListShops
} from "@workspace/api-client-react";
import { getListUsersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Users as UsersIcon, Plus, Edit, Trash2, Store, AlertCircle } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  agent: "Agent",
  shop: "Do'kon",
  delivery: "Haydovchi",
};

const ROLE_COLORS: Record<string, string> = {
  admin: "bg-violet-100 text-violet-700 border-violet-200",
  agent: "bg-blue-100 text-blue-700 border-blue-200",
  shop: "bg-amber-100 text-amber-700 border-amber-200",
  delivery: "bg-emerald-100 text-emerald-700 border-emerald-200",
};

export default function Users() {
  const [roleFilter, setRoleFilter] = useState<string | undefined>(undefined);
  const { data: usersData, isLoading } = useListUsers({ role: roleFilter as any });
  const users = (usersData as any)?.users || [];

  const { data: shopsData } = useListShops({});
  const shops = (shopsData as any)?.shops || (Array.isArray(shopsData) ? shopsData : []);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);

  const emptyForm = { username: "", password: "", name: "", email: "", role: "", phone: "", telegramChatId: "", isActive: true, shopId: "", newPassword: "" };
  const [formData, setFormData] = useState({ ...emptyForm });

  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Build a set of shopIds already taken by shop-role users
  const { data: allUsersData } = useListUsers({ role: "shop" as any });
  const allShopUsers = (allUsersData as any)?.users || [];
  const takenShopIds = useMemo(() => {
    const taken = new Set<number>();
    allShopUsers.forEach((u: any) => { if (u.shopId) taken.add(u.shopId); });
    return taken;
  }, [allShopUsers]);

  const createMutation = useCreateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "Foydalanuvchi muvaffaqiyatli yaratildi!" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setIsCreateOpen(false);
        setFormData({ ...emptyForm });
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err.message, variant: "destructive" });
      },
    },
  });

  const updateMutation = useUpdateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "Foydalanuvchi yangilandi!" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
        setIsEditOpen(false);
      },
      onError: (err: any) => {
        toast({ title: "Xato", description: err?.response?.data?.message || err.message, variant: "destructive" });
      },
    },
  });

  const deleteMutation = useDeleteUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "Foydalanuvchi o'chirildi" });
        queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      },
    },
  });

  const handleCreate = () => {
    createMutation.mutate({
      data: {
        username: formData.username,
        password: formData.password,
        name: formData.name,
        email: formData.email,
        role: formData.role as any,
        phone: formData.phone || undefined,
        telegramChatId: formData.telegramChatId || undefined,
        shopId: (formData.role === "shop" && formData.shopId) ? parseInt(formData.shopId) as any : undefined,
      } as any,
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
        telegramChatId: formData.telegramChatId || undefined,
        isActive: formData.isActive,
        shopId: (selectedUser.role === "shop" && formData.shopId) ? parseInt(formData.shopId) as any : (formData.shopId === "" ? null : undefined),
        ...(formData.newPassword.trim() ? { password: formData.newPassword.trim() } : {}),
      } as any,
    });
  };

  const openEdit = (user: any) => {
    setSelectedUser(user);
    setFormData({
      ...emptyForm,
      name: user.name,
      email: user.email || "",
      phone: user.phone || "",
      telegramChatId: user.telegramChatId || "",
      isActive: user.isActive,
      role: user.role,
      shopId: user.shopId ? String(user.shopId) : "",
      username: user.username,
      password: "",
      newPassword: "",
    });
    setIsEditOpen(true);
  };

  // For edit: exclude this user's own shopId from "taken"
  const takenShopIdsForEdit = useMemo(() => {
    if (!selectedUser) return takenShopIds;
    const s = new Set(takenShopIds);
    if (selectedUser.shopId) s.delete(selectedUser.shopId);
    return s;
  }, [takenShopIds, selectedUser]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Foydalanuvchilar</h1>
          <p className="text-muted-foreground">Tizim foydalanuvchilari va do'kon loginlarini boshqaring.</p>
        </div>

        <Dialog open={isCreateOpen} onOpenChange={(o) => { setIsCreateOpen(o); if (!o) setFormData({ ...emptyForm }); }}>
          <DialogTrigger asChild>
            <Button className="rounded-xl shadow-md">
              <Plus className="h-4 w-4 mr-2" /> Foydalanuvchi qo'shish
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Yangi foydalanuvchi yaratish</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Foydalanuvchi nomi *</Label>
                  <Input
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    placeholder="login"
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Parol *</Label>
                  <Input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    autoComplete="new-password"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>To'liq ism *</Label>
                  <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Rol *</Label>
                  <Select value={formData.role} onValueChange={(v) => setFormData({ ...formData, role: v, shopId: "" })}>
                    <SelectTrigger><SelectValue placeholder="Rolni tanlang..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="agent">Savdo agenti</SelectItem>
                      <SelectItem value="shop">Do'kon foydalanuvchisi</SelectItem>
                      <SelectItem value="delivery">Haydovchi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Telefon</Label>
                  <Input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                </div>
              </div>

              {/* Shop assignment — only for shop role */}
              {formData.role === "shop" && (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 p-3">
                  <Label className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                    <Store className="h-4 w-4" /> Do'kon biriktirish
                  </Label>
                  <Select value={formData.shopId} onValueChange={(v) => setFormData({ ...formData, shopId: v })}>
                    <SelectTrigger className="bg-white dark:bg-background">
                      <SelectValue placeholder="Do'konni tanlang..." />
                    </SelectTrigger>
                    <SelectContent>
                      {shops.map((shop: any) => {
                        const isTaken = takenShopIds.has(shop.id);
                        return (
                          <SelectItem
                            key={shop.id}
                            value={String(shop.id)}
                            disabled={isTaken}
                          >
                            <span className={isTaken ? "text-muted-foreground line-through" : ""}>
                              {shop.name}
                            </span>
                            {isTaken && (
                              <span className="ml-2 text-xs text-red-500">(band)</span>
                            )}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Har bir do'kon uchun faqat 1 ta login ruxsat etiladi.
                  </p>
                </div>
              )}

              {/* Telegram Chat ID — for delivery and admin roles */}
              {(formData.role === "delivery" || formData.role === "admin") && (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 dark:bg-sky-900/20 p-3">
                  <Label className="flex items-center gap-2 text-sky-800 dark:text-sky-300 font-semibold text-sm">
                    ✈️ Telegram Chat ID
                  </Label>
                  <Input
                    placeholder="Masalan: 123456789"
                    value={formData.telegramChatId}
                    onChange={(e) => setFormData({ ...formData, telegramChatId: e.target.value })}
                    className="bg-white dark:bg-background font-mono"
                  />
                  <p className="text-xs text-sky-700 dark:text-sky-400">
                    Foydalanuvchi botga /start yuborgandan so'ng, @userinfobot orqali chat ID ni aniqlang.
                  </p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Bekor qilish</Button>
              <Button
                onClick={handleCreate}
                disabled={
                  !formData.username || !formData.password || !formData.name || !formData.role ||
                  createMutation.isPending
                }
              >
                {createMutation.isPending ? "Yaratilmoqda..." : "Foydalanuvchi yaratish"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs
        value={roleFilter || "all"}
        onValueChange={(v) => setRoleFilter(v === "all" ? undefined : v)}
        className="w-full"
      >
        <TabsList>
          <TabsTrigger value="all">Barcha</TabsTrigger>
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
                <th className="px-6 py-4">Do'kon</th>
                <th className="px-6 py-4">Holat</th>
                <th className="px-6 py-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">
                    Foydalanuvchilar yuklanmoqda...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    <UsersIcon className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>Foydalanuvchilar topilmadi.</p>
                  </td>
                </tr>
              ) : (
                users.map((u: any) => (
                  <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-foreground">{u.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">@{u.username}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">{u.email || "—"}</div>
                      <div className="text-xs text-muted-foreground">{u.phone || "—"}</div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className={ROLE_COLORS[u.role] || ""}>
                        {ROLE_LABELS[u.role] || u.role}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      {u.role === "shop" ? (
                        u.shopName ? (
                          <div className="flex items-center gap-1.5">
                            <Store className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span className="font-medium text-amber-800 dark:text-amber-300">{u.shopName}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-red-500 flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> Biriktirilmagan
                          </span>
                        )
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {u.isActive ? (
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none">Faol</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-muted-foreground">Nofaol</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => openEdit(u)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive"
                          onClick={() => {
                            if (confirm("Ushbu foydalanuvchini o'chirishga ishonchingiz komilmi?")) {
                              deleteMutation.mutate({ id: u.id });
                            }
                          }}
                        >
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
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Foydalanuvchini tahrirlash</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>To'liq ism *</Label>
                <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Telefon</Label>
              <Input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
            </div>

            <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 dark:bg-sky-900/20 p-3">
              <Label className="flex items-center gap-2 text-sky-800 dark:text-sky-300 font-semibold text-sm">
                ✈️ Telegram Chat ID
              </Label>
              <Input
                placeholder="Masalan: 123456789"
                value={formData.telegramChatId}
                onChange={(e) => setFormData({ ...formData, telegramChatId: e.target.value })}
                className="bg-white dark:bg-background font-mono"
              />
              <p className="text-xs text-sky-700 dark:text-sky-400">
                Foydalanuvchi @DistriHubNotifyBot botini ishga tushirib, /start buyrug'ini yuborsin va ularga chat ID ni ko'rsating.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-900/20 p-3">
              <Label className="flex items-center gap-2 text-blue-800 dark:text-blue-300 font-semibold text-sm">
                🔑 Parolni yangilash
              </Label>
              <Input
                type="password"
                placeholder="Bo'sh qoldiring — parol o'zgarmaydi"
                value={formData.newPassword}
                onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                autoComplete="new-password"
                className="bg-white dark:bg-background"
              />
              <p className="text-xs text-blue-600 dark:text-blue-400">
                Yangi parol kiritsangiz, foydalanuvchi keyingi kirishda shu paroldan foydalanadi.
              </p>
            </div>

            {/* Shop assignment for shop-role users */}
            {selectedUser?.role === "shop" && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 p-3">
                <Label className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                  <Store className="h-4 w-4" /> Do'kon
                </Label>
                <Select
                  value={formData.shopId || "none"}
                  onValueChange={(v) => setFormData({ ...formData, shopId: v === "none" ? "" : v })}
                >
                  <SelectTrigger className="bg-white dark:bg-background">
                    <SelectValue placeholder="Do'konni tanlang..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— Biriktirilmagan —</SelectItem>
                    {shops.map((shop: any) => {
                      const isTaken = takenShopIdsForEdit.has(shop.id);
                      return (
                        <SelectItem key={shop.id} value={String(shop.id)} disabled={isTaken}>
                          <span className={isTaken ? "text-muted-foreground line-through" : ""}>
                            {shop.name}
                          </span>
                          {isTaken && <span className="ml-2 text-xs text-red-500">(band)</span>}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Har bir do'kon uchun faqat 1 ta login ruxsat etiladi.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between mt-1 p-3 border border-border rounded-xl bg-muted/30">
              <div className="space-y-0.5">
                <Label>Faol holati</Label>
                <p className="text-xs text-muted-foreground">Foydalanuvchiga tizimga kirishga ruxsat berish</p>
              </div>
              <Switch
                checked={formData.isActive}
                onCheckedChange={(c) => setFormData({ ...formData, isActive: c })}
              />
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

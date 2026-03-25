import { useState } from "react";
import { useListPromotions, useCreatePromotion, useUpdatePromotion, useDeletePromotion } from "@workspace/api-client-react";
import { getListPromotionsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Tags, Plus, Trash2, Edit, Percent } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { format } from "date-fns";

export default function Promotions() {
  const { data: promotionsData, isLoading } = useListPromotions({});
  const promotions = promotionsData?.promotions || [];

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({ 
    title: "", code: "", discountType: "percentage", discountValue: 0, 
    minOrderAmount: 0, targetRole: "all", isActive: true,
    startDate: "", endDate: ""
  });

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createMutation = useCreatePromotion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Aksiya yaratildi" });
        queryClient.invalidateQueries({ queryKey: getListPromotionsQueryKey() });
        setIsOpen(false);
      }
    }
  });

  const updateMutation = useUpdatePromotion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Aksiya yangilandi" });
        queryClient.invalidateQueries({ queryKey: getListPromotionsQueryKey() });
        setIsOpen(false);
      }
    }
  });

  const deleteMutation = useDeletePromotion({
    mutation: {
      onSuccess: () => {
        toast({ title: "Aksiya o'chirildi" });
        queryClient.invalidateQueries({ queryKey: getListPromotionsQueryKey() });
      }
    }
  });

  const resetForm = () => {
    setFormData({ title: "", code: "", discountType: "percentage", discountValue: 0, minOrderAmount: 0, targetRole: "all", isActive: true, startDate: "", endDate: "" });
    setEditingId(null);
  };

  const handleSave = () => {
    const data = {
      title: formData.title,
      code: formData.code || undefined,
      discountType: formData.discountType as any,
      discountValue: Number(formData.discountValue),
      minOrderAmount: Number(formData.minOrderAmount) || undefined,
      targetRole: formData.targetRole === "all" ? undefined : formData.targetRole as any,
      isActive: formData.isActive,
      startDate: formData.startDate ? new Date(formData.startDate).toISOString() : undefined,
      endDate: formData.endDate ? new Date(formData.endDate).toISOString() : undefined,
    };

    if (editingId) {
      updateMutation.mutate({ id: editingId, data });
    } else {
      createMutation.mutate({ data });
    }
  };

  const openEdit = (promo: any) => {
    setFormData({
      title: promo.title,
      code: promo.code || "",
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      minOrderAmount: promo.minOrderAmount || 0,
      targetRole: promo.targetRole || "all",
      isActive: promo.isActive,
      startDate: promo.startDate ? promo.startDate.substring(0, 10) : "",
      endDate: promo.endDate ? promo.endDate.substring(0, 10) : ""
    });
    setEditingId(promo.id);
    setIsOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold font-display">Aksiyalar</h1>
          <p className="text-muted-foreground">Chegirma kampaniyalarini yarating va boshqaring.</p>
        </div>
        
        <Dialog open={isOpen} onOpenChange={(o) => { setIsOpen(o); if(!o) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="rounded-xl shadow-md"><Plus className="h-4 w-4 mr-2" /> Aksiya qo'shish</Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingId ? "Aksiyani tahrirlash" : "Aksiya yaratish"}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4 max-h-[70vh] overflow-y-auto px-1">
              <div className="space-y-2">
                <Label>Kampaniya nomi *</Label>
                <Input value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} placeholder="masalan: Yozgi savdo 2024" />
              </div>
              <div className="space-y-2">
                <Label>Promokod (ixtiyoriy)</Label>
                <Input value={formData.code} onChange={e => setFormData({...formData, code: e.target.value})} placeholder="masalan: YOZ20" className="uppercase" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Chegirma turi</Label>
                  <Select value={formData.discountType} onValueChange={v => setFormData({...formData, discountType: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Foiz (%)</SelectItem>
                      <SelectItem value="fixed">Belgilangan miqdor ($)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Chegirma miqdori *</Label>
                  <Input type="number" value={formData.discountValue} onChange={e => setFormData({...formData, discountValue: Number(e.target.value)})} min={0} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Minimal buyurtma miqdori ($)</Label>
                <Input type="number" value={formData.minOrderAmount} onChange={e => setFormData({...formData, minOrderAmount: Number(e.target.value)})} min={0} />
              </div>
              <div className="space-y-2">
                <Label>Maqsadli auditoriya</Label>
                <Select value={formData.targetRole} onValueChange={v => setFormData({...formData, targetRole: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Barcha</SelectItem>
                    <SelectItem value="shop">Faqat do'konlar</SelectItem>
                    <SelectItem value="agent">Faqat agentlar</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Boshlanish sanasi</Label>
                  <Input type="date" value={formData.startDate} onChange={e => setFormData({...formData, startDate: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label>Tugash sanasi</Label>
                  <Input type="date" value={formData.endDate} onChange={e => setFormData({...formData, endDate: e.target.value})} />
                </div>
              </div>
              <div className="flex items-center justify-between p-3 border border-border rounded-xl mt-2 bg-muted/30">
                <Label>Faol holati</Label>
                <Switch checked={formData.isActive} onCheckedChange={c => setFormData({...formData, isActive: c})} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsOpen(false)}>Bekor qilish</Button>
              <Button onClick={handleSave} disabled={!formData.title || formData.discountValue <= 0 || createMutation.isPending || updateMutation.isPending}>
                {editingId ? "O'zgarishlarni saqlash" : "Yaratish"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
          <div className="col-span-full py-20 text-center text-muted-foreground">Aksiyalar yuklanmoqda...</div>
        ) : promotions.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-card border border-border border-dashed rounded-2xl">
            <Tags className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
            <p className="text-muted-foreground">Faol aksiyalar yo'q. Sotuvni oshirish uchun aksiya yarating!</p>
          </div>
        ) : (
          promotions.map((promo) => (
            <Card key={promo.id} className={`border-none shadow-md shadow-black/5 flex flex-col relative overflow-hidden transition-all ${!promo.isActive ? 'opacity-70 grayscale-[0.5]' : ''}`}>
              <div className={`h-2 w-full absolute top-0 left-0 ${promo.isActive ? 'bg-primary' : 'bg-muted-foreground'}`} />
              <div className="p-6 flex-1">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="font-bold text-lg leading-tight line-clamp-2 pr-2">{promo.title}</h3>
                  <Badge variant={promo.isActive ? 'default' : 'secondary'} className="shrink-0">{promo.isActive ? 'Faol' : 'Nofaol'}</Badge>
                </div>
                
                <div className="flex items-center gap-2 mb-4 bg-muted/50 p-3 rounded-xl border border-border">
                  <Percent className="h-5 w-5 text-primary" />
                  <div className="font-display font-bold text-2xl text-primary">
                    {promo.discountType === 'percentage' ? `${promo.discountValue}% CHEGIRMA` : `$${promo.discountValue} CHEGIRMA`}
                  </div>
                </div>

                <div className="space-y-2 text-sm text-muted-foreground mb-6">
                  {promo.code && <div className="flex justify-between"><span className="font-medium text-foreground">Kod:</span> <span className="font-mono bg-muted px-2 py-0.5 rounded text-foreground">{promo.code}</span></div>}
                  {promo.minOrderAmount > 0 && <div className="flex justify-between"><span>Min buyurtma:</span> <span className="font-medium text-foreground">${promo.minOrderAmount}</span></div>}
                  <div className="flex justify-between"><span>Maqsad:</span> <span className="capitalize">{promo.targetRole === 'shop' ? 'Do\'konlar' : promo.targetRole === 'agent' ? 'Agentlar' : 'Barchasi'}</span></div>
                  <div className="flex justify-between"><span>Ishlatilgan:</span> <span className="font-medium text-foreground">{promo.usageCount} marta</span></div>
                  
                  {(promo.startDate || promo.endDate) && (
                    <div className="pt-2 mt-2 border-t border-border flex flex-col text-xs">
                      {promo.startDate && <span>Boshlanadi: {format(new Date(promo.startDate), 'MMM dd, yyyy')}</span>}
                      {promo.endDate && <span className={new Date(promo.endDate) < new Date() ? "text-red-500 font-medium" : ""}>Muddati tugaydi: {format(new Date(promo.endDate), 'MMM dd, yyyy')}</span>}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="p-4 pt-0 border-t border-border mt-auto bg-muted/10 flex justify-end gap-2 pt-4">
                <Button size="sm" variant="outline" onClick={() => openEdit(promo)}>
                  <Edit className="h-4 w-4 mr-2" /> Tahrirlash
                </Button>
                <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10 border-destructive/20" onClick={() => {
                  if (confirm('Ushbu aksiyani o\'chirasizmi?')) deleteMutation.mutate({ id: promo.id });
                }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

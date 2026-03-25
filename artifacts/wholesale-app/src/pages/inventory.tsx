import { useState } from "react";
import { useListInventory, useUpdateInventory, useListStockMovements } from "@workspace/api-client-react";
import { getListInventoryQueryKey, getListStockMovementsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Boxes, History, Package } from "lucide-react";

export default function Inventory() {
  const [activeTab, setActiveTab] = useState("all");
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [adjustQty, setAdjustQty] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const { data: inventoryData, isLoading: inventoryLoading } = useListInventory({ lowStock: activeTab === "low" ? true : undefined });
  const inventory = inventoryData?.items || [];

  const { data: movementsData, isLoading: movementsLoading } = useListStockMovements({});
  const movements = movementsData?.movements || [];

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const updateMutation = useUpdateInventory({
    mutation: {
      onSuccess: () => {
        toast({ title: "Inventory updated successfully" });
        queryClient.invalidateQueries({ queryKey: getListInventoryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListStockMovementsQueryKey() });
        setIsDialogOpen(false);
      }
    }
  });

  const handleAdjustSubmit = () => {
    if (!selectedItem) return;
    updateMutation.mutate({
      id: selectedItem.productId,
      data: {
        quantity: Number(adjustQty),
        reason: adjustReason || "Manual adjustment"
      }
    });
  };

  const openAdjustDialog = (item: any) => {
    setSelectedItem(item);
    setAdjustQty(item.quantity);
    setAdjustReason("");
    setIsDialogOpen(true);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-display text-foreground">Inventory Management</h1>
        <p className="text-muted-foreground mt-1">Track and adjust product stock levels.</p>
      </div>

      <Tabs defaultValue="all" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="all" className="flex items-center gap-2">
            <Boxes className="h-4 w-4" /> All Stock
          </TabsTrigger>
          <TabsTrigger value="low" className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Low Stock Alerts
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value={activeTab} className="mt-0">
          <Card className="border-none shadow-md shadow-black/5 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                  <tr>
                    <th className="px-6 py-4">Product Name</th>
                    <th className="px-6 py-4">SKU</th>
                    <th className="px-6 py-4 text-right">In Stock</th>
                    <th className="px-6 py-4 text-right">Min Level</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {inventoryLoading ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-8 text-center text-muted-foreground">Loading inventory...</td>
                    </tr>
                  ) : inventory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                        <Package className="h-10 w-10 mx-auto mb-3 opacity-20" />
                        <p>No inventory items found.</p>
                      </td>
                    </tr>
                  ) : (
                    inventory.map((item) => (
                      <tr key={item.id} className={`hover:bg-muted/30 transition-colors ${item.isLowStock ? 'bg-red-50/50 dark:bg-red-900/10' : ''}`}>
                        <td className="px-6 py-4 font-medium">{item.productName}</td>
                        <td className="px-6 py-4 font-mono text-muted-foreground">{item.sku}</td>
                        <td className={`px-6 py-4 text-right font-bold ${item.isLowStock ? 'text-red-600' : 'text-emerald-600'}`}>
                          {item.quantity}
                        </td>
                        <td className="px-6 py-4 text-right text-muted-foreground">{item.minStockLevel}</td>
                        <td className="px-6 py-4 text-center">
                          {item.isLowStock ? (
                            <Badge variant="destructive" className="bg-red-100 text-red-700 hover:bg-red-100 border-red-200">Low Stock</Badge>
                          ) : (
                            <Badge variant="outline" className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200">In Stock</Badge>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button size="sm" variant="outline" onClick={() => openAdjustDialog(item)}>
                            Adjust
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="mt-8">
        <h2 className="text-xl font-bold font-display text-foreground mb-4 flex items-center gap-2">
          <History className="h-5 w-5" /> Recent Movements
        </h2>
        <Card className="border-none shadow-md shadow-black/5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground font-medium border-b border-border">
                <tr>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Product</th>
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4 text-right">Quantity</th>
                  <th className="px-6 py-4">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {movementsLoading ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">Loading movements...</td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">No recent movements.</td>
                  </tr>
                ) : (
                  movements.slice(0, 10).map((movement) => (
                    <tr key={movement.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4 text-muted-foreground">{format(new Date(movement.createdAt), 'MMM dd, HH:mm')}</td>
                      <td className="px-6 py-4 font-medium">{movement.productName}</td>
                      <td className="px-6 py-4">
                        <Badge variant="outline" className={
                          movement.type === 'in' ? 'bg-emerald-100 text-emerald-700' :
                          movement.type === 'out' ? 'bg-blue-100 text-blue-700' :
                          'bg-amber-100 text-amber-700'
                        }>
                          {movement.type.toUpperCase()}
                        </Badge>
                      </td>
                      <td className={`px-6 py-4 text-right font-bold ${movement.type === 'out' ? 'text-red-600' : 'text-emerald-600'}`}>
                        {movement.type === 'out' ? '-' : '+'}{movement.quantity}
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">{movement.reason || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust Stock: {selectedItem?.productName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>New Quantity</Label>
              <Input 
                type="number" 
                value={adjustQty} 
                onChange={(e) => setAdjustQty(Number(e.target.value))}
                min={0}
              />
            </div>
            <div className="space-y-2">
              <Label>Reason for adjustment</Label>
              <Input 
                placeholder="e.g. Manual inventory count"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleAdjustSubmit} disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saving..." : "Save Adjustment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

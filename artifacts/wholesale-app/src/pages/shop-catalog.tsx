import { useState, useMemo } from "react";
import { useListProducts, useCreateOrder } from "@workspace/api-client-react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, ShoppingCart, Plus, Minus, Package, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/hooks/use-toast";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetFooter } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

interface CartItem {
  product: any;
  quantity: number;
}

const USD_RATE = Number(localStorage.getItem("usd_rate") || "12700");

function fmtPrice(amount: number, currency?: string): string {
  if (!currency || currency === "USD") {
    return `$${amount.toFixed(2)}`;
  }
  return `${Math.round(amount).toLocaleString("uz-UZ")} so'm`;
}

function fmtUzs(amount: number, currency?: string): string | null {
  if (!currency || currency === "USD") {
    return `≈ ${Math.round(amount * USD_RATE).toLocaleString("uz-UZ")} so'm`;
  }
  return null;
}

function priceInUzs(amount: number, currency?: string): number {
  if (!currency || currency === "USD") return amount * USD_RATE;
  return amount;
}

export default function ShopCatalog() {
  const [search, setSearch] = useState("");
  const { data: productsData, isLoading } = useListProducts({ search });
  const products = productsData?.products || [];
  
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  
  const { user } = useAuth();
  const { toast } = useToast();

  const createOrderMutation = useCreateOrder({
    mutation: {
      onSuccess: () => {
        toast({ title: "Buyurtma muvaffaqiyatli amalga oshirildi!" });
        setCart([]);
        setIsCartOpen(false);
      }
    }
  });

  const addToCart = (product: any) => {
    const existing = cart.find(i => i.product.id === product.id);
    const currentQty = existing ? existing.quantity : 0;
    if (currentQty >= product.stockQuantity) {
      toast({ title: "Zaxira yetarli emas", description: `Faqat ${product.stockQuantity} dona mavjud`, variant: "destructive", duration: 2000 });
      return;
    }
    setCart(prev => {
      const ex = prev.find(i => i.product.id === product.id);
      if (ex) {
        return prev.map(i => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { product, quantity: 1 }];
    });
    toast({ title: `${product.name} savatga qo'shildi`, duration: 2000 });
  };

  const updateQuantity = (productId: number, delta: number) => {
    setCart(prev => prev.map(i => {
      if (i.product.id === productId) {
        const newQ = i.quantity + delta;
        if (newQ > i.product.stockQuantity) return i;
        return newQ > 0 ? { ...i, quantity: newQ } : i;
      }
      return i;
    }));
  };

  const removeCartItem = (productId: number) => {
    setCart(prev => prev.filter(i => i.product.id !== productId));
  };

  const cartTotalUzs = useMemo(() => {
    return cart.reduce((total, item) =>
      total + priceInUzs(item.product.wholesalePrice, item.product.currency) * item.quantity, 0);
  }, [cart]);

  const cartAllSameCurrency = useMemo(() => {
    if (cart.length === 0) return null;
    const c = cart[0].product.currency || "USD";
    return cart.every(i => (i.product.currency || "USD") === c) ? c : null;
  }, [cart]);

  const cartTotalDisplay = useMemo(() => {
    if (cartAllSameCurrency === "UZS") {
      return `${Math.round(cartTotalUzs).toLocaleString("uz-UZ")} so'm`;
    }
    const usd = cart.reduce((t, i) => {
      const c = i.product.currency || "USD";
      const usdPrice = c === "USD" ? i.product.wholesalePrice : i.product.wholesalePrice / USD_RATE;
      return t + usdPrice * i.quantity;
    }, 0);
    return `$${usd.toFixed(2)}`;
  }, [cart, cartTotalUzs, cartAllSameCurrency]);

  const handleCheckout = () => {
    if (!user?.shopId) {
      toast({ title: "Xato", description: "Siz do'kon bilan bog'lanmagansiz.", variant: "destructive" });
      return;
    }
    createOrderMutation.mutate({
      data: {
        shopId: user.shopId,
        items: cart.map(i => ({ productId: i.product.id, quantity: i.quantity }))
      }
    });
  };

  return (
    <div className="space-y-6 relative">
      {/* Header & Cart trigger */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sticky top-0 bg-background/80 backdrop-blur-md z-10 py-2 -mx-4 px-4 sm:mx-0 sm:px-0">
        <div>
          <h1 className="text-3xl font-bold font-display text-primary">Ulgurji katalog</h1>
          <p className="text-muted-foreground">Do'koningiz uchun mahsulotlarni ulgurji narxlarda buyurtma qiling.</p>
        </div>
        
        <div className="flex items-center gap-4 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Qidirish..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-card border-none shadow-sm rounded-xl"
            />
          </div>
          
          <Sheet open={isCartOpen} onOpenChange={setIsCartOpen}>
            <SheetTrigger asChild>
              <Button className="relative rounded-xl bg-card text-foreground hover:bg-muted border border-border shadow-sm">
                <ShoppingCart className="h-5 w-5 mr-2" />
                Savat
                {cart.length > 0 && (
                  <span className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full animate-in zoom-in">
                    {cart.length}
                  </span>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-md flex flex-col">
              <SheetHeader>
                <SheetTitle className="flex items-center">
                  <ShoppingCart className="mr-2 h-5 w-5" /> Sizning savatingiz
                </SheetTitle>
              </SheetHeader>
              
              <div className="flex-1 overflow-y-auto py-6 space-y-4">
                {cart.length === 0 ? (
                  <div className="text-center text-muted-foreground py-10">
                    <Package className="h-12 w-12 mx-auto mb-3 opacity-20" />
                    <p>Savatingiz bo'sh.</p>
                    <Button variant="link" onClick={() => setIsCartOpen(false)} className="mt-2">Xaridni davom ettirish</Button>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.product.id} className="flex gap-4 bg-muted/30 p-3 rounded-xl border border-border/50">
                      <div className="h-16 w-16 bg-white rounded-lg flex items-center justify-center border border-border">
                        <Package className="h-8 w-8 text-muted-foreground/30" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-sm line-clamp-1">{item.product.name}</h4>
                        <div>
                          <p className="text-primary font-bold text-sm">{fmtPrice(item.product.wholesalePrice, item.product.currency)}</p>
                          {fmtUzs(item.product.wholesalePrice, item.product.currency) && (
                            <p className="text-xs text-muted-foreground">{fmtUzs(item.product.wholesalePrice, item.product.currency)}</p>
                          )}
                        </div>
                        
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center gap-2 bg-background border border-border rounded-lg p-0.5">
                            <button onClick={() => updateQuantity(item.product.id, -1)} className="p-1 hover:bg-muted rounded"><Minus className="h-3 w-3" /></button>
                            <span className="text-xs font-medium w-4 text-center">{item.quantity}</span>
                            <button onClick={() => updateQuantity(item.product.id, 1)} disabled={item.quantity >= item.product.stockQuantity} className="p-1 hover:bg-muted rounded disabled:opacity-40 disabled:cursor-not-allowed"><Plus className="h-3 w-3" /></button>
                          </div>
                          <button onClick={() => removeCartItem(item.product.id)} className="text-destructive/70 hover:text-destructive p-1">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              
              {cart.length > 0 && (
                <div className="border-t border-border pt-4 mt-auto">
                  <div className="flex justify-between items-center mb-4">
                    <span className="font-semibold text-muted-foreground">Jami</span>
                    <div className="text-right">
                      <div className="text-xl font-bold font-display">{cartTotalDisplay}</div>
                      {cartAllSameCurrency !== "UZS" && (
                        <div className="text-xs text-muted-foreground">≈ {Math.round(cartTotalUzs).toLocaleString("uz-UZ")} so'm</div>
                      )}
                    </div>
                  </div>
                  <Button 
                    className="w-full h-12 rounded-xl text-lg font-semibold bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
                    onClick={handleCheckout}
                    disabled={createOrderMutation.isPending}
                  >
                    {createOrderMutation.isPending ? "Bajarilmoqda..." : "Buyurtma berish"}
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {/* Product Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[...Array(8)].map((_, i) => (
            <Card key={i} className="border-none shadow-sm"><CardContent className="p-4 h-[300px] flex flex-col justify-between"><Skeleton className="h-32 w-full rounded-lg mb-4"/><Skeleton className="h-6 w-3/4 mb-2"/><Skeleton className="h-4 w-1/2 mb-4"/><Skeleton className="h-10 w-full rounded-lg"/></CardContent></Card>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-20 bg-card rounded-2xl border border-border border-dashed">
          <Search className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-muted-foreground">Qidiruvingiz bo'yicha mahsulot topilmadi.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {products.map((product) => (
            <Card key={product.id} className="border-none shadow-md shadow-black/5 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col overflow-hidden group">
              <div className="h-48 bg-muted/20 relative flex items-center justify-center p-6 group-hover:bg-muted/30 transition-colors">
                {product.stockQuantity <= 0 && (
                  <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] z-10 flex items-center justify-center">
                    <Badge variant="destructive" className="text-sm px-3 py-1">Zaxirada yo'q</Badge>
                  </div>
                )}
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt={product.name} className="h-full object-contain mix-blend-multiply" />
                ) : (
                  <Package className="h-20 w-20 text-muted-foreground/20" />
                )}
                <Badge className="absolute top-3 left-3 bg-white/90 text-foreground border-none shadow-sm font-semibold hover:bg-white">{product.brandName}</Badge>
              </div>
              <CardContent className="p-5 flex-1 flex flex-col">
                <div className="mb-1 text-xs text-muted-foreground font-mono">{product.sku}</div>
                <h3 className="font-bold text-lg leading-tight mb-2 line-clamp-2 flex-1">{product.name}</h3>
                
                <div className="flex items-end justify-between mt-auto pt-4 border-t border-border/50">
                  <div>
                    <p className="text-xs text-muted-foreground line-through decoration-muted-foreground/50">
                      Chakana: {fmtPrice(product.unitPrice, product.currency)}
                    </p>
                    <p className="text-2xl font-display font-bold text-primary">
                      {fmtPrice(product.wholesalePrice, product.currency)}
                    </p>
                    {fmtUzs(product.wholesalePrice, product.currency) && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {fmtUzs(product.wholesalePrice, product.currency)}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground mb-1">Zaxira: {product.stockQuantity}</p>
                    <p className="text-xs font-mono text-muted-foreground/70">{product.currency || "USD"}</p>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="p-5 pt-0">
                {(() => {
                  const cartQty = cart.find(i => i.product.id === product.id)?.quantity ?? 0;
                  const atMax = cartQty >= product.stockQuantity && product.stockQuantity > 0;
                  return (
                    <Button 
                      className="w-full rounded-xl bg-foreground hover:bg-foreground/90 text-background font-semibold" 
                      disabled={product.stockQuantity <= 0 || atMax}
                      onClick={() => addToCart(product)}
                    >
                      {atMax
                        ? <><Package className="h-4 w-4 mr-2" /> Maksimal ({cartQty}/{product.stockQuantity})</>
                        : cartQty > 0
                          ? <><Plus className="h-4 w-4 mr-2" /> Yana qo'shish ({cartQty})</>
                          : <><Plus className="h-4 w-4 mr-2" /> Savatga qo'shish</>
                      }
                    </Button>
                  );
                })()}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

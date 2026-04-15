import { Router } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import brandsRouter from "./brands";
import productsRouter from "./products";
import inventoryRouter from "./inventory";
import shopsRouter from "./shops";
import ordersRouter from "./orders";
import deliveriesRouter from "./deliveries";
import promotionsRouter from "./promotions";
import reportsRouter from "./reports";
import storageRouter from "./storage";

const router = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(brandsRouter);
router.use(productsRouter);
router.use(inventoryRouter);
router.use(shopsRouter);
router.use(ordersRouter);
router.use(deliveriesRouter);
router.use(promotionsRouter);
router.use(reportsRouter);
router.use(storageRouter);

export default router;

import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { getAuth } from "../config/auth.js";
import {
  Category,
  Coupon,
  Product,
  Store,
  User,
} from "../models/index.js";
import { COUPON_TYPE, ROLES } from "../utils/constants.js";
import { slugify } from "../utils/slugify.js";

async function ensureUserViaBetterAuth(auth, { name, email, password, role, phone, address }) {
  const normalizedEmail = email.trim().toLowerCase();
  let existing = await User.findOne({ email: normalizedEmail });

  if (!existing) {
    // Public sign-up hook forbids 'admin'; sign up as 'customer' or 'manager' via Better Auth
    // so Better Auth hashes the password and creates the credential account properly.
    const signupRole = role === ROLES.MANAGER ? ROLES.MANAGER : ROLES.CUSTOMER;
    await auth.api.signUpEmail({
      body: {
        name,
        email: normalizedEmail,
        password,
        role: signupRole,
        phone: phone || "",
        address: address || "",
      },
    });
    existing = await User.findOne({ email: normalizedEmail });
  }

  if (!existing) {
    throw new Error(`Failed to create user ${normalizedEmail} via Better Auth`);
  }

  // Promote admin (or ensure fields match seed config)
  existing.role = role;
  existing.isActive = true;
  existing.emailVerified = true;
  if (phone) existing.phone = phone;
  if (address) existing.address = address;
  await existing.save();

  return existing;
}

const CATEGORIES_DATA = [
  {
    name: "Fresh Vegetables",
    description: "Farm-fresh seasonal vegetables delivered daily.",
    image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600",
  },
  {
    name: "Fresh Fruits",
    description: "Sweet, crisp, and naturally ripened fruits.",
    image: "https://images.unsplash.com/photo-1619566636858-adf3ef46400b?w=600",
  },
  {
    name: "Dairy & Eggs",
    description: "Fresh milk, farm eggs, yogurt, butter, and cheese.",
    image: "https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=600",
  },
  {
    name: "Rice & Grains",
    description: "Premium Miniket, Chinigura, lentils, and pantry staples.",
    image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600",
  },
  {
    name: "Cooking Oils & Spices",
    description: "Soybean oil, mustard oil, turmeric, chili, and whole spices.",
    image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600",
  },
  {
    name: "Meat & Fish",
    description: "Hygienically processed poultry, beef, and freshwater fish.",
    image: "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=600",
  },
  {
    name: "Snacks & Beverages",
    description: "Tea, coffee, biscuits, juices, and everyday refreshments.",
    image: "https://images.unsplash.com/photo-1599490659213-e2b9527bd087?w=600",
  },
  {
    name: "Bakery & Breakfast",
    description: "Freshly baked breads, oats, honey, and morning essentials.",
    image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600",
  },
];

// 34 products: includes 13 discounted items and 4 out-of-stock items across 2 stores & 8 categories
const PRODUCTS_DATA = [
  // Store 0: MeraMart Dhanmondi Fresh (18 products)
  { storeIdx: 0, cat: "Fresh Vegetables", name: "Organic Red Tomatoes", unit: "1 kg", price: 95, discountPrice: 78, stock: 60, ratingAvg: 4.6, description: "Juicy farm-picked organic red tomatoes ideal for curries and salads.", image: "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=600" },
  { storeIdx: 0, cat: "Fresh Vegetables", name: "Diamond Potatoes", unit: "1 kg", price: 55, discountPrice: null, stock: 120, ratingAvg: 4.5, description: "Clean, firm Munshiganj diamond potatoes for everyday cooking.", image: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=600" },
  { storeIdx: 0, cat: "Fresh Vegetables", name: "Local Red Onions", unit: "1 kg", price: 115, discountPrice: 98, stock: 90, ratingAvg: 4.4, description: "Aromatic deshi red onions, essential for Bangladeshi dishes.", image: "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=600" },
  { storeIdx: 0, cat: "Fresh Vegetables", name: "Fresh Green Chili", unit: "250 g", price: 45, discountPrice: null, stock: 75, ratingAvg: 4.7, description: "Crisp and spicy fresh green chilies harvested daily.", image: "https://images.unsplash.com/photo-1588252303782-cb80119abd6d?w=600" },
  { storeIdx: 0, cat: "Fresh Vegetables", name: "Baby Spinach Bundle", unit: "500 g", price: 65, discountPrice: null, stock: 0, ratingAvg: 4.8, description: "Tender washed baby spinach leaves packed with iron and vitamins.", image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=600" },
  { storeIdx: 0, cat: "Fresh Fruits", name: "Sagar Banana", unit: "12 pcs", price: 140, discountPrice: 120, stock: 45, ratingAvg: 4.7, description: "Naturally sweet ripe Sagar bananas, great for breakfast and smoothies.", image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=600" },
  { storeIdx: 0, cat: "Fresh Fruits", name: "Royal Gala Apples", unit: "1 kg", price: 320, discountPrice: 285, stock: 35, ratingAvg: 4.8, description: "Crisp imported Royal Gala apples with balanced sweetness.", image: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=600" },
  { storeIdx: 0, cat: "Dairy & Eggs", name: "Farm Fresh Brown Eggs", unit: "12 pcs", price: 165, discountPrice: 150, stock: 80, ratingAvg: 4.9, description: "Clean, protein-rich brown eggs directly from certified poultry farms.", image: "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=600" },
  { storeIdx: 0, cat: "Dairy & Eggs", name: "Pasteurized Full Cream Milk", unit: "1 L", price: 95, discountPrice: null, stock: 50, ratingAvg: 4.6, description: "Rich UHT pasteurized full cream cow milk for drinking and desserts.", image: "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=600" },
  { storeIdx: 0, cat: "Dairy & Eggs", name: "Bogra Sweet Yogurt (Doi)", unit: "500 g", price: 190, discountPrice: null, stock: 0, ratingAvg: 4.9, description: "Traditional creamy Bogra mishti doi set in hygienic containers.", image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?w=600" },
  { storeIdx: 0, cat: "Rice & Grains", name: "Premium Miniket Rice", unit: "5 kg", price: 420, discountPrice: 390, stock: 40, ratingAvg: 4.7, description: "Long-grain polished Miniket rice that cooks fluffy and non-sticky.", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600" },
  { storeIdx: 0, cat: "Rice & Grains", name: "Red Lentils (Deshi Moshur Dal)", unit: "1 kg", price: 155, discountPrice: null, stock: 70, ratingAvg: 4.8, description: "Fast-cooking small-grain deshi red lentils rich in plant protein.", image: "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?w=600" },
  { storeIdx: 0, cat: "Cooking Oils & Spices", name: "Fortified Soybean Oil", unit: "2 L", price: 360, discountPrice: 340, stock: 55, ratingAvg: 4.5, description: "Cholesterol-free vitamin-A fortified soybean oil for daily cooking.", image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600" },
  { storeIdx: 0, cat: "Cooking Oils & Spices", name: "Pure Turmeric Powder", unit: "200 g", price: 110, discountPrice: null, stock: 65, ratingAvg: 4.6, description: "100% pure stone-ground turmeric with vibrant color and aroma.", image: "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=600" },
  { storeIdx: 0, cat: "Meat & Fish", name: "Skinless Broiler Chicken Breast", unit: "1 kg", price: 360, discountPrice: 325, stock: 25, ratingAvg: 4.7, description: "Fresh halal-certified boneless chicken breast, cleaned and ready to cook.", image: "https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=600" },
  { storeIdx: 0, cat: "Meat & Fish", name: "Rui Fish Steak Cuts", unit: "1 kg", price: 480, discountPrice: null, stock: 18, ratingAvg: 4.6, description: "Freshwater Rui fish cleaned and sliced into even curry steaks.", image: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=600" },
  { storeIdx: 0, cat: "Snacks & Beverages", name: "Sylhet Premium Black Tea", unit: "400 g", price: 240, discountPrice: 215, stock: 50, ratingAvg: 4.8, description: "Strong, brisk CTC black tea leaves sourced from Sylhet gardens.", image: "https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=600" },
  { storeIdx: 0, cat: "Bakery & Breakfast", name: "Whole Wheat Sandwich Bread", unit: "400 g", price: 85, discountPrice: null, stock: 30, ratingAvg: 4.5, description: "Soft whole-wheat loaf baked fresh every morning with zero trans fat.", image: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600" },

  // Store 1: MeraMart Gulshan Organic (16 products)
  { storeIdx: 1, cat: "Fresh Vegetables", name: "Organic Broccoli Crown", unit: "500 g", price: 130, discountPrice: 110, stock: 35, ratingAvg: 4.7, description: "Crunchy nutrient-dense organic broccoli crowns for stir-fries and steaming.", image: "https://images.unsplash.com/photo-1459411621453-7b03977f4bfc?w=600" },
  { storeIdx: 1, cat: "Fresh Vegetables", name: "Sweet Orange Carrots", unit: "1 kg", price: 90, discountPrice: null, stock: 80, ratingAvg: 4.6, description: "Fresh crunchy carrots great for salads, soups, and halua.", image: "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?w=600" },
  { storeIdx: 1, cat: "Fresh Vegetables", name: "Crisp Green Cucumbers", unit: "1 kg", price: 75, discountPrice: null, stock: 65, ratingAvg: 4.5, description: "Cool hydrating deshi cucumbers harvested fresh.", image: "https://images.unsplash.com/photo-1449300079323-02e209d9d3a6?w=600" },
  { storeIdx: 1, cat: "Fresh Fruits", name: "Sweet Malta Oranges", unit: "1 kg", price: 270, discountPrice: 240, stock: 40, ratingAvg: 4.8, description: "Juicy vitamin-C rich Malta oranges ideal for fresh juice.", image: "https://images.unsplash.com/photo-1547514701-42782101795e?w=600" },
  { storeIdx: 1, cat: "Fresh Fruits", name: "Seedless Green Grapes", unit: "500 g", price: 240, discountPrice: null, stock: 0, ratingAvg: 4.7, description: "Crisp and sweet seedless green table grapes.", image: "https://images.unsplash.com/photo-1537640538966-79f369143f8f?w=600" },
  { storeIdx: 1, cat: "Fresh Fruits", name: "Ripe Red Pomegranates", unit: "1 kg", price: 390, discountPrice: 350, stock: 28, ratingAvg: 4.8, description: "Ruby-red sweet pomegranates bursting with antioxidants.", image: "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=600" },
  { storeIdx: 1, cat: "Dairy & Eggs", name: "Salted Creamery Butter", unit: "200 g", price: 250, discountPrice: null, stock: 42, ratingAvg: 4.7, description: "Rich churned salted butter for parathas, toast, and baking.", image: "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=600" },
  { storeIdx: 1, cat: "Dairy & Eggs", name: "Mozzarella Shredded Cheese", unit: "250 g", price: 340, discountPrice: 299, stock: 30, ratingAvg: 4.6, description: "Smooth-melting mozzarella cheese for homemade pizza and pasta.", image: "https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?w=600" },
  { storeIdx: 1, cat: "Rice & Grains", name: "Aromatic Chinigura Polao Rice", unit: "1 kg", price: 165, discountPrice: null, stock: 85, ratingAvg: 4.9, description: "Fragrant short-grain Dinajpur Chinigura rice for polao and biryani.", image: "https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?w=600" },
  { storeIdx: 1, cat: "Rice & Grains", name: "Whole Wheat Atta Flour", unit: "2 kg", price: 135, discountPrice: null, stock: 95, ratingAvg: 4.6, description: "Finely milled whole-grain atta for soft rotis and parathas.", image: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=600" },
  { storeIdx: 1, cat: "Cooking Oils & Spices", name: "Cold-Pressed Mustard Oil", unit: "500 ml", price: 220, discountPrice: 195, stock: 50, ratingAvg: 4.8, description: "Pungent pure ghani-pressed mustard oil for bhorta and fish curry.", image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=600" },
  { storeIdx: 1, cat: "Cooking Oils & Spices", name: "Whole Garam Masala Mix", unit: "100 g", price: 180, discountPrice: null, stock: 45, ratingAvg: 4.7, description: "Balanced blend of cardamom, cinnamon, cloves, and bay leaves.", image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600" },
  { storeIdx: 1, cat: "Meat & Fish", name: "Beef Regular Curry Cut", unit: "1 kg", price: 780, discountPrice: null, stock: 20, ratingAvg: 4.8, description: "Fresh halal-certified bone-in beef cut for traditional bhuna and curry.", image: "https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=600" },
  { storeIdx: 1, cat: "Meat & Fish", name: "Padma Hilsa (Ilish) Whole", unit: "1 kg", price: 1650, discountPrice: null, stock: 0, ratingAvg: 5.0, description: "Seasonal silver Hilsa fish cleaned and chilled for authentic ilish dishes.", image: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=600" },
  { storeIdx: 1, cat: "Snacks & Beverages", name: "Roasted Arabica Instant Coffee", unit: "100 g", price: 390, discountPrice: 345, stock: 40, ratingAvg: 4.7, description: "Rich freeze-dried Arabica instant coffee with smooth crema.", image: "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=600" },
  { storeIdx: 1, cat: "Bakery & Breakfast", name: "Rolled Oats & Sundarbans Honey Combo", unit: "750 g", price: 460, discountPrice: 410, stock: 38, ratingAvg: 4.9, description: "Heart-healthy rolled oats paired with raw Sundarbans multiflora honey.", image: "https://images.unsplash.com/photo-1517673132405-a56a62b18caf?w=600" },
];

const COUPONS_DATA = [
  {
    code: "WELCOME10",
    type: COUPON_TYPE.PERCENTAGE,
    value: 10,
    minOrderAmount: 300,
    maxDiscount: 200,
    expiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    usageLimit: 500,
    isActive: true,
  },
  {
    code: "FRESH100",
    type: COUPON_TYPE.FIXED,
    value: 100,
    minOrderAmount: 600,
    maxDiscount: null,
    expiry: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
    usageLimit: 250,
    isActive: true,
  },
  {
    code: "BIGSAVE15",
    type: COUPON_TYPE.PERCENTAGE,
    value: 15,
    minOrderAmount: 1200,
    maxDiscount: 350,
    expiry: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    usageLimit: 100,
    isActive: true,
  },
];

async function runSeed() {
  await connectDB();
  const auth = await getAuth();

  console.log("1. Seeding Admin & Manager accounts via Better Auth...");
  const adminUser = await ensureUserViaBetterAuth(auth, {
    name: process.env.SEED_ADMIN_NAME || "MeraMart Admin",
    email: process.env.SEED_ADMIN_EMAIL || "admin@meramart.com",
    password: process.env.SEED_ADMIN_PASSWORD || "AdminPassword123",
    role: ROLES.ADMIN,
    phone: "+8801700000001",
    address: "MeraMart HQ, Banani, Dhaka",
  });

  const manager1 = await ensureUserViaBetterAuth(auth, {
    name: process.env.SEED_MANAGER1_NAME || "Dhanmondi Store Manager",
    email: process.env.SEED_MANAGER1_EMAIL || "manager1@meramart.com",
    password: process.env.SEED_MANAGER1_PASSWORD || "ManagerPassword123",
    role: ROLES.MANAGER,
    phone: "+8801700000002",
    address: "Road 27, Dhanmondi, Dhaka",
  });

  const manager2 = await ensureUserViaBetterAuth(auth, {
    name: process.env.SEED_MANAGER2_NAME || "Gulshan Store Manager",
    email: process.env.SEED_MANAGER2_EMAIL || "manager2@meramart.com",
    password: process.env.SEED_MANAGER2_PASSWORD || "ManagerPassword123",
    role: ROLES.MANAGER,
    phone: "+8801700000003",
    address: "Gulshan Avenue, Dhaka",
  });

  console.log("2. Seeding Stores...");
  const storesInput = [
    {
      name: "MeraMart Dhanmondi Fresh",
      slug: "meramart-dhanmondi-fresh",
      address: "House 18, Road 27, Dhanmondi, Dhaka 1209",
      contact: { phone: "+8801711001122", email: "dhanmondi@meramart.com" },
      manager: manager1._id,
      isActive: true,
    },
    {
      name: "MeraMart Gulshan Organic",
      slug: "meramart-gulshan-organic",
      address: "Plot 42, Gulshan Avenue, Gulshan-1, Dhaka 1212",
      contact: { phone: "+8801711003344", email: "gulshan@meramart.com" },
      manager: manager2._id,
      isActive: true,
    },
  ];

  const stores = [];
  for (const s of storesInput) {
    const doc = await Store.findOneAndUpdate(
      { slug: s.slug },
      { $set: s },
      { upsert: true, new: true }
    );
    stores.push(doc);
  }

  console.log("3. Seeding Categories...");
  const categoryMap = new Map();
  for (const c of CATEGORIES_DATA) {
    const slug = slugify(c.name);
    const doc = await Category.findOneAndUpdate(
      { slug },
      { $set: { ...c, slug, isActive: true } },
      { upsert: true, new: true }
    );
    categoryMap.set(c.name, doc._id);
  }

  console.log("4. Seeding 34 Products (including discounted & out-of-stock)...");
  let productCount = 0;
  for (const p of PRODUCTS_DATA) {
    const storeDoc = stores[p.storeIdx];
    const categoryId = categoryMap.get(p.cat);
    const slug = slugify(p.name);

    await Product.findOneAndUpdate(
      { store: storeDoc._id, slug },
      {
        $set: {
          store: storeDoc._id,
          category: categoryId,
          name: p.name,
          slug,
          description: p.description,
          image: p.image,
          unit: p.unit,
          price: p.price,
          discountPrice: p.discountPrice,
          stock: p.stock,
          ratingAvg: p.ratingAvg,
          isFeatured: Boolean(p.isFeatured ?? (p.ratingAvg >= 4.8 && p.stock > 0)),
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );
    productCount += 1;
  }

  console.log("5. Seeding Sample Coupons...");
  for (const c of COUPONS_DATA) {
    await Coupon.findOneAndUpdate(
      { code: c.code },
      { $setOnInsert: c },
      { upsert: true, new: true }
    );
  }

  console.log("\nSeed completed successfully!");
  console.log(`- Admin:    ${adminUser.email}`);
  console.log(`- Managers: ${manager1.email}, ${manager2.email}`);
  console.log(`- Stores:   ${stores.length}`);
  console.log(`- Categories: ${categoryMap.size}`);
  console.log(`- Products: ${productCount} (discounted + out-of-stock included)`);
  console.log(`- Coupons:  ${COUPONS_DATA.map((c) => c.code).join(", ")}`);
}

runSeed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

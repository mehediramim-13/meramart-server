import mongoose from "mongoose";
import { Order, Product, Store, Transaction, User } from "../models/index.js";
import { ORDER_STATUS, PAYMENT_STATUS } from "../utils/constants.js";

function toObjectId(id) {
  return id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(id);
}

function getDaysAgoDate(days = 30) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d;
}

export async function getAdminOverview() {
  const since30Days = getDaysAgoDate(30);

  const [userAgg, storeAgg, productAgg, orderAgg, revenueAgg] = await Promise.all([
    User.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalUsers: { $sum: 1 },
                activeUsers: {
                  $sum: { $cond: [{ $ne: ["$isActive", false] }, 1, 0] },
                },
                inactiveUsers: {
                  $sum: { $cond: [{ $eq: ["$isActive", false] }, 1, 0] },
                },
              },
            },
          ],
          byRole: [
            { $group: { _id: "$role", count: { $sum: 1 } } },
            { $project: { _id: 0, role: "$_id", count: 1 } },
          ],
        },
      },
    ]),

    Store.aggregate([
      {
        $group: {
          _id: null,
          totalStores: { $sum: 1 },
          activeStores: { $sum: { $cond: ["$isActive", 1, 0] } },
          inactiveStores: { $sum: { $cond: ["$isActive", 0, 1] } },
        },
      },
    ]),

    Product.aggregate([
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
          outOfStockProducts: { $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] } },
          lowStockProducts: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", 5] }] },
                1,
                0,
              ],
            },
          },
          discountedProducts: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$discountPrice", null] },
                    { $lt: ["$discountPrice", "$price"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),

    Order.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                deliveredOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.DELIVERED] }, 1, 0],
                  },
                },
                cancelledOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.CANCELLED] }, 1, 0],
                  },
                },
                pendingOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.PENDING] }, 1, 0],
                  },
                },
              },
            },
          ],
          statusBreakdown: [
            { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
            { $project: { _id: 0, status: "$_id", count: 1 } },
            { $sort: { count: -1 } },
          ],
          paymentMethodBreakdown: [
            {
              $group: {
                _id: "$paymentMethod",
                count: { $sum: 1 },
                totalAmount: { $sum: "$total" },
              },
            },
            {
              $project: {
                _id: 0,
                paymentMethod: "$_id",
                count: 1,
                totalAmount: { $round: ["$totalAmount", 2] },
              },
            },
          ],
          topProducts: [
            {
              $match: {
                paymentStatus: PAYMENT_STATUS.PAID,
                orderStatus: { $ne: ORDER_STATUS.CANCELLED },
              },
            },
            { $unwind: "$items" },
            {
              $group: {
                _id: "$items.product",
                name: { $first: "$items.name" },
                unit: { $first: "$items.unit" },
                image: { $first: "$items.image" },
                unitsSold: { $sum: "$items.quantity" },
                revenue: { $sum: "$items.lineTotal" },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
            {
              $project: {
                _id: 0,
                productId: "$_id",
                name: 1,
                unit: 1,
                image: 1,
                unitsSold: 1,
                revenue: { $round: ["$revenue", 2] },
              },
            },
          ],
        },
      },
    ]),

    // Revenue strictly from successful Paid transactions belonging to non-cancelled orders
    Transaction.aggregate([
      { $match: { status: PAYMENT_STATUS.PAID } },
      {
        $lookup: {
          from: "orders",
          localField: "order",
          foreignField: "_id",
          as: "orderDoc",
          pipeline: [{ $project: { orderStatus: 1 } }],
        },
      },
      { $unwind: { path: "$orderDoc", preserveNullAndEmptyArrays: true } },
      { $match: { "orderDoc.orderStatus": { $ne: ORDER_STATUS.CANCELLED } } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: "$amount" },
                paidTransactions: { $sum: 1 },
                avgOrderValue: { $avg: "$amount" },
              },
            },
            {
              $project: {
                _id: 0,
                totalRevenue: { $round: ["$totalRevenue", 2] },
                paidTransactions: 1,
                avgOrderValue: { $round: ["$avgOrderValue", 2] },
              },
            },
          ],
          salesOverTime: [
            { $match: { time: { $gte: since30Days } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$time" } },
                revenue: { $sum: "$amount" },
                transactions: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            {
              $project: {
                _id: 0,
                date: "$_id",
                revenue: { $round: ["$revenue", 2] },
                transactions: 1,
              },
            },
          ],
          topStores: [
            {
              $group: {
                _id: "$store",
                revenue: { $sum: "$amount" },
                paidOrders: { $sum: 1 },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
            {
              $lookup: {
                from: "stores",
                localField: "_id",
                foreignField: "_id",
                as: "storeDoc",
                pipeline: [{ $project: { name: 1, slug: 1 } }],
              },
            },
            { $unwind: { path: "$storeDoc", preserveNullAndEmptyArrays: true } },
            {
              $project: {
                _id: 0,
                storeId: "$_id",
                name: { $ifNull: ["$storeDoc.name", "Unknown Store"] },
                slug: { $ifNull: ["$storeDoc.slug", ""] },
                revenue: { $round: ["$revenue", 2] },
                paidOrders: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);

  const userTotals = userAgg[0]?.totals?.[0] || {
    totalUsers: 0,
    activeUsers: 0,
    inactiveUsers: 0,
  };
  delete userTotals._id;

  const storeTotals = storeAgg[0] || {
    totalStores: 0,
    activeStores: 0,
    inactiveStores: 0,
  };
  delete storeTotals._id;

  const productTotals = productAgg[0] || {
    totalProducts: 0,
    activeProducts: 0,
    outOfStockProducts: 0,
    lowStockProducts: 0,
    discountedProducts: 0,
  };
  delete productTotals._id;

  const orderTotals = orderAgg[0]?.totals?.[0] || {
    totalOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    pendingOrders: 0,
  };
  delete orderTotals._id;

  const revenueSummary = revenueAgg[0]?.summary?.[0] || {
    totalRevenue: 0,
    paidTransactions: 0,
    avgOrderValue: 0,
  };

  return {
    revenue: revenueSummary,
    users: {
      ...userTotals,
      byRole: userAgg[0]?.byRole || [],
    },
    stores: storeTotals,
    products: productTotals,
    orders: {
      ...orderTotals,
      statusBreakdown: orderAgg[0]?.statusBreakdown || [],
      paymentMethodBreakdown: orderAgg[0]?.paymentMethodBreakdown || [],
    },
    salesOverTime: revenueAgg[0]?.salesOverTime || [],
    topStores: revenueAgg[0]?.topStores || [],
    topProducts: orderAgg[0]?.topProducts || [],
  };
}

export async function getManagerOverview(storeId) {
  const storeObjId = toObjectId(storeId);
  const since30Days = getDaysAgoDate(30);

  const [storeDoc, productAgg, orderAgg, revenueAgg, lowStockList] = await Promise.all([
    Store.findById(storeObjId).select("name slug address contact isActive").lean(),

    Product.aggregate([
      { $match: { store: storeObjId } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
          inStockProducts: { $sum: { $cond: [{ $gt: ["$stock", 0] }, 1, 0] } },
          outOfStockProducts: { $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] } },
          lowStockProducts: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ["$stock", 0] }, { $lte: ["$stock", 5] }] },
                1,
                0,
              ],
            },
          },
          discountedProducts: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$discountPrice", null] },
                    { $lt: ["$discountPrice", "$price"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),

    Order.aggregate([
      { $match: { store: storeObjId, isVisibleToManager: true } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                pendingOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.PENDING] }, 1, 0],
                  },
                },
                deliveredOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.DELIVERED] }, 1, 0],
                  },
                },
                cancelledOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.CANCELLED] }, 1, 0],
                  },
                },
              },
            },
          ],
          statusBreakdown: [
            { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
            { $project: { _id: 0, status: "$_id", count: 1 } },
            { $sort: { count: -1 } },
          ],
          topProducts: [
            {
              $match: {
                paymentStatus: PAYMENT_STATUS.PAID,
                orderStatus: { $ne: ORDER_STATUS.CANCELLED },
              },
            },
            { $unwind: "$items" },
            {
              $group: {
                _id: "$items.product",
                name: { $first: "$items.name" },
                unit: { $first: "$items.unit" },
                image: { $first: "$items.image" },
                unitsSold: { $sum: "$items.quantity" },
                revenue: { $sum: "$items.lineTotal" },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
            {
              $project: {
                _id: 0,
                productId: "$_id",
                name: 1,
                unit: 1,
                image: 1,
                unitsSold: 1,
                revenue: { $round: ["$revenue", 2] },
              },
            },
          ],
        },
      },
    ]),

    Transaction.aggregate([
      { $match: { store: storeObjId, status: PAYMENT_STATUS.PAID } },
      {
        $lookup: {
          from: "orders",
          localField: "order",
          foreignField: "_id",
          as: "orderDoc",
          pipeline: [{ $project: { orderStatus: 1 } }],
        },
      },
      { $unwind: { path: "$orderDoc", preserveNullAndEmptyArrays: true } },
      { $match: { "orderDoc.orderStatus": { $ne: ORDER_STATUS.CANCELLED } } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: "$amount" },
                paidTransactions: { $sum: 1 },
                avgOrderValue: { $avg: "$amount" },
              },
            },
            {
              $project: {
                _id: 0,
                totalRevenue: { $round: ["$totalRevenue", 2] },
                paidTransactions: 1,
                avgOrderValue: { $round: ["$avgOrderValue", 2] },
              },
            },
          ],
          salesOverTime: [
            { $match: { time: { $gte: since30Days } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$time" } },
                revenue: { $sum: "$amount" },
                transactions: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
            {
              $project: {
                _id: 0,
                date: "$_id",
                revenue: { $round: ["$revenue", 2] },
                transactions: 1,
              },
            },
          ],
        },
      },
    ]),

    Product.find({ store: storeObjId, isActive: true, stock: { $lte: 5 } })
      .select("name unit stock price discountPrice image")
      .sort({ stock: 1 })
      .limit(10)
      .lean(),
  ]);

  const productTotals = productAgg[0] || {
    totalProducts: 0,
    activeProducts: 0,
    inStockProducts: 0,
    outOfStockProducts: 0,
    lowStockProducts: 0,
    discountedProducts: 0,
  };
  delete productTotals._id;

  const orderTotals = orderAgg[0]?.totals?.[0] || {
    totalOrders: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
  };
  delete orderTotals._id;

  const revenueSummary = revenueAgg[0]?.summary?.[0] || {
    totalRevenue: 0,
    paidTransactions: 0,
    avgOrderValue: 0,
  };

  return {
    store: storeDoc,
    revenue: revenueSummary,
    products: productTotals,
    orders: {
      ...orderTotals,
      statusBreakdown: orderAgg[0]?.statusBreakdown || [],
    },
    salesOverTime: revenueAgg[0]?.salesOverTime || [],
    topProducts: orderAgg[0]?.topProducts || [],
    lowStockAlerts: lowStockList,
  };
}

export async function getCustomerOrderStats(customerId) {
  const customerObjId = toObjectId(customerId);
  const [agg] = await Order.aggregate([
    { $match: { customer: customerObjId } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalSpent: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$paymentStatus", PAYMENT_STATUS.PAID] },
                        { $ne: ["$orderStatus", ORDER_STATUS.CANCELLED] },
                      ],
                    },
                    "$total",
                    0,
                  ],
                },
              },
              pendingOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.PENDING] }, 1, 0],
                },
              },
              deliveredOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.DELIVERED] }, 1, 0],
                },
              },
              cancelledOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", ORDER_STATUS.CANCELLED] }, 1, 0],
                },
              },
              activeOrders: {
                $sum: {
                  $cond: [
                    {
                      $not: [
                        {
                          $in: [
                            "$orderStatus",
                            [ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED],
                          ],
                        },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          {
            $project: {
              _id: 0,
              totalOrders: 1,
              totalSpent: { $round: ["$totalSpent", 2] },
              pendingOrders: 1,
              deliveredOrders: 1,
              completedOrders: "$deliveredOrders",
              cancelledOrders: 1,
              activeOrders: 1,
            },
          },
        ],
        statusBreakdown: [
          { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
          { $project: { _id: 0, status: "$_id", count: 1 } },
        ],
        recentOrders: [
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "stores",
              localField: "store",
              foreignField: "_id",
              as: "storeDoc",
              pipeline: [{ $project: { name: 1, slug: 1 } }],
            },
          },
          { $unwind: { path: "$storeDoc", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              orderNumber: 1,
              orderStatus: 1,
              paymentStatus: 1,
              paymentMethod: 1,
              total: 1,
              itemCount: { $size: { $ifNull: ["$items", []] } },
              store: {
                $cond: {
                  if: { $ifNull: ["$storeDoc._id", false] },
                  then: {
                    _id: "$storeDoc._id",
                    name: "$storeDoc.name",
                    slug: "$storeDoc.slug",
                  },
                  else: null,
                },
              },
              createdAt: 1,
            },
          },
        ],
      },
    },
  ]);

  const summary = agg?.summary?.[0] || {
    totalOrders: 0,
    totalSpent: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    activeOrders: 0,
  };

  return {
    ...summary,
    statusBreakdown: agg?.statusBreakdown || [],
    recentOrders: agg?.recentOrders || [],
  };
}

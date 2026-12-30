const Plan = require("../models/Plan");
const plans = require("../seed/planData");
const cache = require("./memoryCache");

const ensurePlansSeeded = async () => {
  try {
    if (plans.length > 0) {
      await Plan.bulkWrite(
        plans.map((plan) => ({
          updateOne: {
            filter: { name: plan.name },
            update: { $set: plan },
            upsert: true,
          },
        }))
      );
    }

    // Remove any obsolete or duplicate plans in DB that are not in planData
    const activeNames = plans.map((p) => p.name);
    const deleted = await Plan.deleteMany({ name: { $nin: activeNames } });

    cache.delByPrefix("plans:");

    const totalCount = await Plan.countDocuments();
    console.log(`[boot] Plans synchronized: ${plans.length} official plans active (deleted ${deleted.deletedCount || 0} obsolete plans, ${totalCount} in DB)`);
  } catch (error) {
    console.error("[boot] Error synchronizing plans:", error.message);
  }
};

module.exports = ensurePlansSeeded;

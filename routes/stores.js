const express = require('express');
const router = express.Router();
const Store = require('../models/Store');
const protect = require('../middleware/auth');

// POST /api/stores
router.post('/', protect, async (req, res) => {
  const { name, address, latitude, longitude } = req.body;
  try {
    if (!name || !address || !latitude || !longitude) {
      return res.status(400).json({ message: 'Please provide all fields' });
    }
    const store = await Store.create({
      name, address,
      location: { type: 'Point', coordinates: [parseFloat(longitude), parseFloat(latitude)] },
      createdBy: req.user.id,
    });
    res.status(201).json(store);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/stores
router.get('/', protect, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const name = req.query.name;
    const query = name ? { name: { $regex: name, $options: 'i' } } : {};
    const stores = await Store.find(query).skip(skip).limit(limit).populate('createdBy', 'name email');
    const total = await Store.countDocuments(query);
    res.json({ total, page, pages: Math.ceil(total / limit), stores });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/stores/nearby
router.get('/nearby', protect, async (req, res) => {
  const { lat, lng, radius } = req.query;
  try {
    if (!lat || !lng) {
      return res.status(400).json({ message: 'Please provide lat and lng' });
    }
    const maxDistance = parseInt(radius) || 5000;
    const stores = await Store.find({
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
          $maxDistance: maxDistance,
        },
      },
    });
    res.json({ count: stores.length, stores });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/stores/distance
router.get('/distance', protect, async (req, res) => {
  const { lat, lng } = req.query;
  try {
    if (!lat || !lng) {
      return res.status(400).json({ message: 'Please provide lat and lng' });
    }
    const stores = await Store.find();
    const results = stores.map((store) => {
      const storeLat = store.location.coordinates[1];
      const storeLng = store.location.coordinates[0];
      const R = 6371;
      const dLat = ((storeLat - parseFloat(lat)) * Math.PI) / 180;
      const dLng = ((storeLng - parseFloat(lng)) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((parseFloat(lat) * Math.PI) / 180) *
          Math.cos((storeLat * Math.PI) / 180) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = (R * c).toFixed(2);
      return { store: store.name, address: store.address, distance: `${distance} km` };
    });
    res.json(results);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/stores/:id
router.put('/:id', protect, async (req, res) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) return res.status(404).json({ message: 'Store not found' });
    if (store.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const { name, address, latitude, longitude } = req.body;
    store.name = name || store.name;
    store.address = address || store.address;
    if (latitude && longitude) {
      store.location = { type: 'Point', coordinates: [parseFloat(longitude), parseFloat(latitude)] };
    }
    const updated = await store.save();
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/stores/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) return res.status(404).json({ message: 'Store not found' });
    if (store.createdBy.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    await store.deleteOne();
    res.json({ message: 'Store deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
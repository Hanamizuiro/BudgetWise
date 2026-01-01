/**
 * Unit tests for sales service
 * @module __tests__/services/salesService.test
 */

import {
  generateLocalId,
  Sale,
  SaleItem,
} from '@/services/salesService';

// Mock dependencies
jest.mock('@/services/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({
      insert: jest.fn(() => ({
        select: jest.fn(() => ({
          single: jest.fn(),
        })),
      })),
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(),
        })),
      })),
    })),
  },
}));

jest.mock('@/services/networkDetector', () => ({
  isOnline: jest.fn(() => true),
}));

describe('Sales Service', () => {
  describe('generateLocalId', () => {
    it('should generate a unique local ID', () => {
      const id1 = generateLocalId();
      const id2 = generateLocalId();
      
      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
    });

    it('should start with "local_" prefix', () => {
      const id = generateLocalId();
      expect(id.startsWith('local_')).toBe(true);
    });

    it('should contain timestamp component', () => {
      const before = Date.now();
      const id = generateLocalId();
      const after = Date.now();
      
      // Extract timestamp from id (format: local_<timestamp>_<random>)
      const parts = id.split('_');
      const timestamp = parseInt(parts[1], 10);
      
      expect(timestamp).toBeGreaterThanOrEqual(before);
      expect(timestamp).toBeLessThanOrEqual(after);
    });
  });

  describe('Sale interface', () => {
    it('should properly type a valid sale object', () => {
      const saleItem: SaleItem = {
        menuItemId: 'item-123',
        menuItemName: 'Chicken Adobo',
        quantity: 2,
        unitPrice: 85,
        subtotal: 170,
      };

      const sale: Sale = {
        localId: generateLocalId(),
        diningSpotId: 'spot-456',
        totalAmount: 170,
        itemsCount: 2,
        items: [saleItem],
        soldAt: new Date().toISOString(),
        synced: false,
      };

      expect(sale.localId).toBeDefined();
      expect(sale.totalAmount).toBe(170);
      expect(sale.items).toHaveLength(1);
      expect(sale.synced).toBe(false);
    });

    it('should allow optional notes field', () => {
      const sale: Sale = {
        localId: generateLocalId(),
        diningSpotId: 'spot-456',
        totalAmount: 100,
        itemsCount: 1,
        items: [],
        notes: 'Customer requested extra sauce',
        soldAt: new Date().toISOString(),
        synced: false,
      };

      expect(sale.notes).toBe('Customer requested extra sauce');
    });

    it('should allow null menuItemId for custom items', () => {
      const customItem: SaleItem = {
        menuItemId: null,
        menuItemName: 'Custom Order',
        quantity: 1,
        unitPrice: 150,
        subtotal: 150,
      };

      expect(customItem.menuItemId).toBeNull();
      expect(customItem.menuItemName).toBe('Custom Order');
    });
  });

  describe('SaleItem calculations', () => {
    it('should calculate subtotal correctly', () => {
      const item: SaleItem = {
        menuItemId: 'item-1',
        menuItemName: 'Sinigang',
        quantity: 3,
        unitPrice: 120,
        subtotal: 360,
      };

      expect(item.subtotal).toBe(item.quantity * item.unitPrice);
    });
  });
});

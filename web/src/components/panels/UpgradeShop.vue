<script setup lang="ts">
import { SHOP_PICKS } from '@/game/data'
import {
  canAddToCart,
  goldAfterCart,
  isInCart,
  shopOffers,
  shopPrice,
  state,
  tileDef,
  toggleCartUpgrade,
} from '@/game/store'
</script>

<template>
  <div v-if="shopOffers().length" class="shop">
    <h3>Building upgrades</h3>
    <p class="gold">{{ goldAfterCart() }} gold</p>
    <p class="hint">{{ state.cart.length }} / {{ SHOP_PICKS }} upgrades selected</p>
    <p class="hint">
      Selected upgrades are bought when you leave for the next city and last for the rest of the
      campaign.
    </p>
    <div class="list">
      <button
        v-for="upgrade in shopOffers()"
        :key="upgrade.id"
        class="item"
        :class="{ selected: isInCart(upgrade.id) }"
        :disabled="!isInCart(upgrade.id) && !canAddToCart(upgrade)"
        @click="toggleCartUpgrade(upgrade.id)"
      >
        <span class="title">
          {{ upgrade.name }}
          <span class="count">{{ tileDef(upgrade.buildingId)?.name }}</span>
          <span class="price">{{
            isInCart(upgrade.id)
              ? `Selected, ${shopPrice(upgrade)} gold`
              : `${shopPrice(upgrade)} gold`
          }}</span>
        </span>
        <span class="desc">{{ upgrade.description }}</span>
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.shop {
  margin-bottom: $spacing * 2;

  h3 {
    font-size: 14px;
    color: $color-muted;
  }
}

.gold {
  margin: 0 0 $spacing;
  font-size: 18px;
  color: $color-accent;
}

.hint {
  margin: 0 0 $spacing;
  font-size: 13px;
  color: $color-muted;
}

.title {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.price {
  margin-left: auto;
  color: $color-accent;
}

.item.selected {
  border-color: $color-accent;
  opacity: 1;
}
</style>

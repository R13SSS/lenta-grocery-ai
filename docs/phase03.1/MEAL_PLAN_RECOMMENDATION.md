# Multi-meal recommendation

`recommendMealPlan` greedily chooses a set of distinct recipes. It uses existing explainable preference scores and a deliberately bounded diversity bonus for unseen cuisines and tags. Diversity is a tie-break/variety nudge, not a replacement for hard exclusions or learned preferences.

This module is deterministic. If there are fewer eligible recipes than requested slots, it returns the available subset. The output preserves per-recipe explanations. No recipe data or ranking quality claim is implied by these synthetic tests.

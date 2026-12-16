<script setup lang="ts">defineProps<{error?:string;notice?:string;busy?:boolean}>()</script>
<template><div aria-live="polite"><v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{error}}</v-alert><v-alert v-if="notice" type="success" variant="tonal" class="mb-4">{{notice}}</v-alert><v-progress-linear v-if="busy" indeterminate color="#00532D" class="mb-4"/></div></template>

Photorealistic House — Standalone 3D GLB Export
================================================

Contents of this package:
- photorealistic_house.glb   Standalone glTF 2.0 binary with all textures embedded
- preview.png                Cutaway architectural preview render (1280 x 800 PNG)
- README.txt                 Specifications, node hierarchy, verification, and notes

File & Scene Specifications
---------------------------
- Format:                   glTF 2.0 Binary (.glb), magic 0x46546c67, version 2
- GLB File Size:            58,991,504 bytes (56.26 MiB / 58.99 MB)
- Preview Image Size:       582,959 bytes (1280 x 800 PNG)
- External Dependencies:    None (0 external buffer URIs, 0 external image URIs)
- Required Extensions:      None (extensionsRequired: [])
- Optional Extensions Used: KHR_texture_transform, KHR_materials_clearcoat,
                            KHR_materials_sheen, KHR_materials_specular,
                            KHR_materials_transmission, KHR_materials_volume,
                            KHR_materials_unlit, KHR_materials_emissive_strength,
                            KHR_materials_anisotropy, KHR_materials_ior
- Scene Dimensions (m):     13.23 m (W) x 3.36 m (H) x 8.74 m (D)
- Rendered Mesh Instances:  642 (616 unique mesh entries, 676 nodes)
- Approximate Vertices:     503,847
- Approximate Triangles:    650,676
- Materials:                119 unique PBR materials
- Embedded Textures:        108 images (max resolution: 1024 x 1024)
                            - 62 opaque color/roughness/metallic/emissive maps: JPEG (q=0.86)
                            - 46 normal/alpha/transmission/small maps: lossless PNG

Universal Compatibility Notes
-----------------------------
- All mesh attributes are standard Float32 buffers (dequantized from KHR_mesh_quantization).
- All compressed KTX2/BasisU textures (including the bathroom shower enclosure) were decoded
  and embedded as standard PNG/JPEG textures so the file opens directly in Blender, macOS
  Quick Look, Windows 3D Viewer, Godot, Unity, Unreal Engine, and web glTF viewers without
  extra decoders or sidecar files.
- All 2,553 bufferViews are 4-byte aligned and bounds-checked.

Named Top-Level Node Hierarchy (under root "Photorealistic_House")
------------------------------------------------------------------
All 30 semantic groups are preserved as separate, selectable nodes:
 1. House_Walls
 2. House_Floor
 3. House_Ceiling
 4. House_Doors_And_Windows
 5. LivingRoom_Sofa
 6. LivingRoom_Table
 7. LivingRoom_LoungeChair
 8. LivingRoom_Armchair
 9. LivingRoom_Ottoman_1
10. LivingRoom_Ottoman_2
11. LivingRoom_SideTable
12. LivingRoom_TV_Console
13. LivingRoom_TV_Wall
14. LivingRoom_Rug
15. LivingRoom_Plant
16. LivingRoom_Art
17. Kitchen_Cabinets
18. Kitchen_Appliances
19. Kitchen_BarStools
20. Kitchen_Decor
21. Bedroom_Bed
22. Bedroom_Nightstand
23. Bedroom_Wardrobe
24. Bedroom_Chair
25. Bedroom_Art
26. Bathroom_Shower
27. Bathroom_Vanity
28. Bathroom_Toilet
29. Hallway_Furniture
30. Lighting_Objects

Note: Inside Blender or a 3D viewer, hide "House_Ceiling" (and downlight discs inside
"Lighting_Objects") for an elevated cutaway view, or leave visible for enclosed interior renders.

Independent Verification Status
-------------------------------
- Binary Check:    Passed (exact length match, 0 out-of-bounds bufferViews, 0 unaligned
                   offsets, 0 invalid PNG/JPEG headers, 0 external URIs).
- Standalone Load: Passed in an isolated blank Three.js GLTFLoader scene with zero access
                   to project assets or external textures (0 console errors, 0 failed or
                   external requests, 0 broken textures).
- Node Check:      All 30 requested top-level nodes verified present and selectable.
- UV / AO Fix:     Preserved TEXCOORD_1 on multi-UV ambient occlusion maps (e.g. bedroom
                   mango velvet chair) and re-verified clean rendering across overview,
                   living room, kitchen, bathroom shower enclosure, and bedroom close-ups.

Known Reconstruction Limitations
--------------------------------
- The floor-plan bathroom measures 1.60 m x 3.24 m, which fits the glass shower enclosure
  (Bathroom_Shower), floating vanity/sink (Bathroom_Vanity), and wall-hung WC (Bathroom_Toilet).
  No bathtub fits inside those exact architectural dimensions without altering the floor plan.
- While seating, tables, TV console, side table, plants, vases, bar stools, pendant lamps,
  tea sets, and the exact original bathroom shower enclosure are detailed 3D GLB/GLTF models,
  architectural shells (walls, floor, ceiling, doors/windows), U-shaped kitchen cabinetry,
  built-in appliances, bed frame/linens, vanity, WC, wardrobe, and hallway console are
  clean PBR parametric meshes matched to the floor plan dimensions.
- Lighting environments (HDRI skybox) and exterior ground/vista backdrops are intentionally
  excluded from the GLB so the interior model imports cleanly into your own 3D lighting rig.
- Exported materials use glTF 2.0 PBR extensions (sheen, clearcoat, transmission); exact
  glass refraction and sheen response may vary slightly across different 3D viewers.

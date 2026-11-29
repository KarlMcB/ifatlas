import json, sys

CW, CH = 240, 160
rooms = []
links = []
ids = {}

def R(key, name, col, row, desc='', items=()):
    ids[key] = f'r-{key}'
    rooms.append({'id': f'r-{key}', 'name': name, 'x': col * CW, 'y': row * CH,
                  'w': 160, 'h': 100, 'description': desc, 'items': list(items),
                  'uses': [], 'step': 0, 'region': '', 'puzzle': '', 'danger': ''})

def L(a, sa, b, sb, label='', dashed=False, arrow='none'):
    links.append({'id': f'l{len(links)+1}', 'from': {'roomId': ids[a], 'side': sa},
                  'to': {'roomId': ids[b], 'side': sb}, 'dashed': dashed, 'arrow': arrow, 'label': label})

# ---------------- ABOVE GROUND (Step 1) ----------------
R('west', 'West of House', 2, 4, '[Step 1] Start. Open mailbox, get leaflet, read, drop.', ['mailbox', 'leaflet'])
R('north', 'North of House', 3, 3)
R('fpath', 'Forest Path', 3, 2, '[Step 1] Climb the tree.')
R('tree', 'Up a Tree', 3, 1, '[Step 1] Get egg from nest, go down. Then TRY to open it (fails) - essential so the Thief can open it later.', ['jeweled egg (TREASURE: 5 take / 5 case)'])
R('forest', 'Forest', 2, 2, 'Where praying at the Altar teleports you.')
R('behind', 'Behind House', 4, 3, '[Step 1] Open the window, enter the house.')
R('kitchen', 'Kitchen', 4, 4, '[Step 1] Get sack and bottle. Sack holds lunch + garlic. KEEP the garlic and the sack. Entering house = +10.', ['brown sack', 'lunch', 'clove of garlic', 'bottle of water'])
R('living', 'Living Room', 3, 4, '[Step 1] Get sword and lantern. Move rug, open trap door, turn on lamp, go down. TROPHY CASE is here: every treasure goes in it. Trap door stays open once you know another exit.', ['sword', 'lantern', 'trophy case'])
R('attic', 'Attic', 5, 4, '[Step 4 / Step 7] Get rope (for Dome Room). Come back later for the nasty knife (best weapon vs the Thief).', ['rope', 'nasty knife'])
R('clearing', 'Clearing', 5, 3)
R('canyon', 'Canyon View', 6, 3)
R('ledge', 'Rocky Ledge', 6, 4)
R('cbottom', 'Canyon Bottom', 6, 5)
R('rainbow', 'End of Rainbow', 8, 5, '[Step 5] Reach by waving the sceptre at Aragain Falls. Pot of gold is here, but carrying too much to take it first time. Thief may steal it (counts as underground).', ['pot of gold (TREASURE: 10 take / 10 case)'])
R('falls', 'Aragain Falls', 10, 5, '[Step 5] Wave the sceptre to make the rainbow solid, then go west x2.')
R('beach', 'Sandy Beach', 11, 3, '[Step 5] Boat lands here (east of the river). Stand up out of the boat. Get shovel. Open buoy for emerald.', ['shovel', 'emerald in red buoy (TREASURE: 5 / 10)'])
R('scave', 'Sandy Cave', 12, 2, '[Step 5] Dig with the shovel 4 times. Drop shovel, take scarab.', ['scarab (TREASURE: 5 / 5)'])
R('barrow', 'Stone Barrow', 1, 4, '[Step 7] END. Enter after the secret path appears. Leads to Zork II.')

L('west', 'ne', 'north', 'sw', 'N')
L('north', 'n', 'fpath', 's', 'N')
L('fpath', 'n', 'tree', 's', 'up / down')
L('fpath', 'w', 'forest', 'e', 'W')
L('north', 'e', 'behind', 'w', 'E')
L('behind', 's', 'kitchen', 'n', 'window (open first)')
L('kitchen', 'w', 'living', 'e', 'W / E')
L('kitchen', 'e', 'attic', 'w', 'up / down')
L('behind', 'e', 'clearing', 'w', 'E')
L('clearing', 'e', 'canyon', 'w', 'E')
L('canyon', 's', 'ledge', 'n', 'down')
L('ledge', 's', 'cbottom', 'n', 'down')
L('cbottom', 'e', 'rainbow', 'w', 'N')
L('rainbow', 'e', 'falls', 'w', 'rainbow (wave sceptre first)', True)
L('falls', 'n', 'beach', 's', 'N x2')
L('beach', 'ne', 'scave', 'sw', 'NE')
L('west', 'w', 'barrow', 'e', 'secret path appears when all treasures are cased', True)

# ---------------- CELLAR AREA & MAZE (Step 2) ----------------
R('cellar', 'Cellar', 4, 12, '[Step 2] Entering = +25. Drop the egg here so the Thief finds and opens it. SAVE before the troll.', ['(drop egg here)'])
R('troll', 'Troll Room', 4, 11, '[Step 2] DANGER: kill the troll with the SWORD (repeat; save/restore as needed). Killing it = +5. Then drop the sword.', ['troll'])
R('maze', 'Maze', 3, 11, '[Step 2] Enter west from Troll Room. Route to Skeleton Room: W, W, up. Route to Cyclops Room: SW, E, S, SE. Grating (unlock with skeleton key) is an alternate exit up to the Clearing.')
R('skel', 'Skeleton Room (Maze)', 2, 11, '[Step 2] SAVE here (Thief may steal the key). If too heavy, you are wounded: wait to heal.', ['bag of coins (TREASURE: 10 / 5)', 'skeleton key'])
R('cyclops', 'Cyclops Room', 3, 10, '[Step 2] Say "Odysseus" (opens a direct path west to the Living Room) OR give lunch then water. No score difference. Treasure Room is up.', ['cyclops'])
R('treasure', 'Treasure Room', 2, 10, '[Step 7] Entering = +25. DANGER: Thief lives here. SAVE first. Kill him with the nasty knife. Take chalice, egg, and stolen treasures.', ['silver chalice (TREASURE: 10 / 5)', 'your egg (now open: clockwork canary)'])
R('chasm', 'East of Chasm', 4, 13)
R('gallery', 'Gallery', 5, 13, '[Step 2] Get the painting, take it up to the trophy case.', ['painting (TREASURE: 4 / 6)'])

L('living', 'sw', 'cellar', 'nw', 'trap door (down)', True)
L('cellar', 'n', 'troll', 's', 'N')
L('troll', 'w', 'maze', 'e', 'W')
L('maze', 'w', 'skel', 'e', 'W, W, up')
L('maze', 'n', 'cyclops', 's', 'SW, E, S, SE', True)
L('cyclops', 'w', 'treasure', 'e', 'up')
L('living', 's', 'cyclops', 'n', 'W x2 (after "Odysseus")', True)
L('cellar', 's', 'chasm', 'n', 'S')
L('chasm', 'e', 'gallery', 'w', 'E')

# ---------------- ROUND ROOM / LOUD ROOM / DOME ----------------
R('ewp', 'East-West Passage', 5, 11)
R('round', 'Round Room', 6, 11, 'Hub: east to Loud Room, southeast to Engravings Cave, south to Narrow Passage.')
R('loud', 'Loud Room', 7, 11, '[Step 3] Type "echo" to quiet the room, then take the platinum bar. Up from here leads to the Dam area.', ['platinum bar (TREASURE: 10 / 5)'])
R('engr', 'Engravings Cave', 7, 12)
R('dome', 'Dome Room', 8, 12, '[Step 4] Tie the rope to the railing, go down.')
R('narrow', 'Narrow Passage', 6, 12)

L('troll', 'e', 'ewp', 'w', 'E')
L('ewp', 'e', 'round', 'w', 'E')
L('round', 'e', 'loud', 'w', 'E')
L('round', 'se', 'engr', 'nw', 'SE')
L('engr', 'e', 'dome', 'w', 'E')
L('round', 's', 'narrow', 'n', 'S')

# ---------------- DAM & RESERVOIR (Step 3) ----------------
R('canyondeep', 'Deep Canyon', 8, 11)
R('dam', 'Dam', 9, 10, '[Step 3] Turn the bolt with the wrench (after pushing the yellow button in the Maintenance Room). Then drop the wrench.')
R('lobby', 'Dam Lobby', 9, 9, '[Step 3] Get the matchbook.', ['matchbook'])
R('maint', 'Maintenance Room', 9, 8, '[Step 3] Get wrench and screwdriver. Push the YELLOW button (releases the bolt).', ['wrench', 'screwdriver'])
R('resS', 'Reservoir South', 8, 10, '[Step 3] After turning the bolt, wait 2 turns for the reservoir to drain.')
R('res', 'Reservoir', 8, 9, '[Step 3] Take the trunk of jewels (when drained).', ['trunk of jewels (TREASURE: 15 / 5)'])
R('resN', 'Reservoir North', 8, 8, '[Step 3] Get the air pump (needed for the boat).', ['air pump'])
R('atlantis', 'Atlantis Room', 8, 7, '[Step 3] Get the crystal trident. Return: up, N, N, W, then down the Slide Room to the Cellar.', ['crystal trident (TREASURE: 4 / 11)'])
R('dambase', 'Dam Base', 11, 10, '[Step 5] Inflate the pile of plastic with the pump. Drop the pump. Put screwdriver + sceptre in the sack (sharp). Board the boat and launch, wait ~4 turns; grab the red buoy; go east to Sandy Beach.', ['pile of plastic (boat)'])

L('loud', 'e', 'canyondeep', 'w', 'up')
L('canyondeep', 'ne', 'dam', 'sw', 'E')
L('dam', 'n', 'lobby', 's', 'N')
L('lobby', 'n', 'maint', 's', 'N')
L('dam', 'w', 'resS', 'e', 'W')
L('resS', 'n', 'res', 's', 'N')
L('res', 'n', 'resN', 's', 'N')
L('resN', 'n', 'atlantis', 's', 'N')
L('dam', 'e', 'dambase', 'w', 'down / E')
L('dambase', 'n', 'beach', 's', 'boat down the Frigid River (red buoy, ~4 turns)', True)

# ---------------- TEMPLE AREA (Step 4) ----------------
R('torch', 'Torch Room', 8, 13, '[Step 4] Get the torch, turn OFF the lamp (the torch is a light). Go south to the Temple. SAVE: the Thief may steal the torch.', ['ivory torch (TREASURE: 14 / 6)'])
R('temple', 'Temple', 8, 14, '[Step 4] Drop everything but the torch. You return here to pick up the matchbook and bell.', ['bell', 'matchbook (if dropped)'])
R('egypt', 'Egyptian Room', 9, 14, '[Step 4] Get the coffin; open it, take the sceptre.', ['gold coffin (TREASURE: 10 / 15)', 'sceptre (TREASURE: 4 / 6)'])
R('altar', 'Altar', 8, 15, '[Step 4] Pray here to be teleported to the Forest (quick way home). Later: take candles + black book, put out candles, then go down x2.', ['candles', 'black book'])
R('hades', 'Entrance to Hades', 8, 16, '[Step 4] Ring bell (you drop it and the candles). Pick up candles, light match, light candles, read the book, put out candles, drop the book. Then go south.')
R('dead', 'Land of the Dead', 8, 17, '[Step 4] Get the crystal skull.', ['crystal skull (TREASURE: 10 / 10)'])

L('dome', 's', 'torch', 'n', 'down (tie rope to railing)')
L('torch', 's', 'temple', 'n', 'S')
L('temple', 'e', 'egypt', 'w', 'E')
L('temple', 's', 'altar', 'n', 'S')
L('altar', 's', 'hades', 'n', 'down x2')
L('hades', 's', 'dead', 'n', 'S')

# ---------------- MIRROR + COAL MINE (Step 6) ----------------
R('mirrorS', 'Mirror Room (south)', 6, 13, '[Step 6] Touch the mirror: you swap to the north Mirror Room.')
R('mirrorN', 'Mirror Room (north)', 6, 14, '[Step 6] Reached by touching the mirror. Route to the Bat Room: N, W, N, W, N.')
R('bat', 'Bat Room', 6, 16, '[Step 6] Hold the garlic (take it OUT of the sack) so the vampire bat ignores you. Get the jade figurine.', ['jade figurine (TREASURE: 5 / 5)'])
R('shaft', 'Shaft Room', 7, 16, '[Step 6] Put candles + screwdriver in the basket. Drop the torch, light the lantern. Coal later goes in the basket; lower it.', ['basket'])
R('gas', 'Gas Room', 7, 17, '[Step 6] DANGER: no open flame here (torch, lit candles). Get the bracelet.', ['sapphire bracelet (TREASURE: 5 / 5)'])
R('ladder', 'Ladder Bottom', 7, 19, '[Step 6] Reached by E, NE, SE, SW, down, down from the Gas Room.')
R('dead2', 'Dead End (coal)', 7, 20, '[Step 6] Get the coal.', ['coal'])
R('timber', 'Timber Room', 6, 19, '[Step 6] Drop everything (and the timber) here, continue west.')
R('drafty', 'Drafty Room', 5, 19, '[Step 6] Entering = +13. Basket arrives here: take the coal, screwdriver, candles.', ['basket (lowered)'])
R('machine', 'Machine Room', 5, 20, '[Step 6] Open machine, put coal in, close it. Turn the switch with the screwdriver. Open it, take the diamond.', ['diamond (TREASURE: 10 / 10)'])

L('narrow', 's', 'mirrorS', 'n', 'S')
L('mirrorS', 's', 'mirrorN', 'n', 'touch mirror (teleport)', True)
L('mirrorN', 's', 'bat', 'n', 'N, W, N, W, N')
L('bat', 'e', 'shaft', 'w', 'E')
L('shaft', 's', 'gas', 'n', 'N, then down')
L('gas', 's', 'ladder', 'n', 'E, NE, SE, SW, down x2')
L('ladder', 's', 'dead2', 'n', 'S')
L('ladder', 'w', 'timber', 'e', 'W')
L('timber', 'w', 'drafty', 'e', 'W')
L('drafty', 's', 'machine', 'n', 'S')
L('shaft', 'sw', 'drafty', 'ne', 'lower basket from the Shaft Room', True)


# ---------------- WALKTHROUGH EXTRAS ----------------
import re
byid = {r['id']: r for r in rooms}

REGIONS = {
    'Above Ground': 'west north fpath tree forest behind kitchen living attic clearing canyon ledge cbottom',
    'Cellar & Maze': 'cellar troll maze skel cyclops chasm gallery ewp round engr',
    'Dam & Reservoir': 'loud canyondeep dam lobby maint resS res resN atlantis',
    'Temple Area': 'dome torch temple egypt altar hades dead',
    'Old Man River': 'dambase beach scave falls rainbow',
    'Coal Mine': 'narrow mirrorS mirrorN bat shaft gas ladder dead2 timber drafty machine',
    'Treasure Room & Barrow': 'treasure barrow',
}
for name, keys in REGIONS.items():
    for k in keys.split():
        byid['r-' + k]['region'] = name

# Order of first visit along the walkthrough.
ORDER = ('west north fpath tree behind kitchen living cellar troll maze skel cyclops chasm gallery '
         'ewp round loud canyondeep dam lobby maint resS res resN atlantis attic engr dome torch temple '
         'egypt altar forest hades dead dambase beach scave falls rainbow narrow mirrorS mirrorN bat shaft '
         'gas ladder dead2 timber drafty machine treasure barrow').split()
for i, k in enumerate(ORDER, 1):
    byid['r-' + k]['step'] = i

USES = {
    'living': ['trophy case: put EVERY treasure here', 'lamp: turn on before going down'],
    'cellar': ['egg: drop it so the Thief can open it'],
    'troll': ['sword: attack the troll, then drop the sword'],
    'cyclops': ['say "Odysseus"  OR  give lunch, then water'],
    'loud': ['say "echo"'],
    'dam': ['wrench: turn the bolt, then drop it'],
    'dome': ['rope: tie to the railing'],
    'hades': ['bell', 'candles + match', 'black book (read here only)'],
    'dambase': ['air pump: inflate the boat', 'sack: carry screwdriver + sceptre'],
    'scave': ['shovel: dig 4 times'],
    'falls': ['sceptre: wave it'],
    'beach': ['stand up out of the boat', 'open the red buoy'],
    'bat': ['garlic: hold it (out of the sack)'],
    'shaft': ['basket: candles, screwdriver, coal', 'lantern on, torch off'],
    'machine': ['coal in machine; turn switch with screwdriver'],
    'treasure': ['nasty knife: kill the Thief'],
    'egypt': ['open the coffin'],
}
for k, v in USES.items():
    byid['r-' + k]['uses'] = v

PUZZLES = {
    'tree': 'Try to OPEN the egg (it fails). Required so the Thief can open it later.',
    'behind': 'Open the window to get into the Kitchen.',
    'living': 'Move rug, open trap door. Once you know another exit the trap door stays open.',
    'troll': 'Kill with the sword. Repeat, save/restore as needed.',
    'cyclops': 'Say "Odysseus" (opens a shortcut to the Living Room) or give lunch then water.',
    'loud': 'Type "echo" to quiet the room, then take the bar.',
    'dam': 'Push the yellow button in the Maintenance Room, then turn the bolt with the wrench.',
    'resS': 'Wait 2 turns for the reservoir to drain.',
    'dome': 'Tie the rope to the railing and climb down.',
    'altar': 'PRAY here to be teleported to the Forest (E, S, E, in, W gets you to the Living Room).',
    'hades': 'Ring bell, pick up candles, light match and candles, read book, put out candles.',
    'dambase': 'Inflate boat with pump. Sharp items (sceptre, screwdriver) puncture it.',
    'falls': 'Wave the sceptre to solidify the rainbow, then go west x2.',
    'scave': 'Dig 4 times with the shovel to find the scarab.',
    'mirrorS': 'Touch the mirror to swap to the north Mirror Room.',
    'bat': 'Hold the garlic or the bat carries you off.',
    'shaft': 'Lower the basket to bring items down to the Drafty Room.',
    'machine': 'Coal in the machine, close it, turn the switch with the screwdriver.',
    'treasure': 'Kill the Thief with the nasty knife; he drops everything he stole.',
}
for k, v in PUZZLES.items():
    byid['r-' + k]['puzzle'] = v

DANGERS = {
    'troll': 'The troll can kill you. Save first; restore if you die.',
    'cellar': 'Save before going north to fight the troll.',
    'skel': 'Save here: the Thief may steal the skeleton key before you use it.',
    'torch': 'Save: the Thief may steal the torch and leave you in the dark (grue).',
    'dambase': 'Do not board the boat carrying sharp items.',
    'gas': 'No open flame (torch, lit candles): the room explodes.',
    'bat': 'Without the garlic the bat drops you in a random spot.',
    'treasure': 'The Thief is here and can kill you. Save first; use the nasty knife.',
    'rainbow': 'The Thief may have taken the pot of gold; you get it back when you kill him.',
}
for k, v in DANGERS.items():
    byid['r-' + k]['danger'] = v

for r in rooms:
    r['description'] = re.sub(r'^\[Step[^\]]*\]\s*', '', r['description'])

# sanity checks
seen = set()
for r in rooms:
    assert r['id'] not in seen
    seen.add(r['id'])
for i, a in enumerate(rooms):
    for b in rooms[i + 1:]:
        assert (a['x'], a['y']) != (b['x'], b['y']), (a['name'], b['name'])

out = {'app': 'ifmapper', 'version': 1, 'rooms': rooms, 'links': links}
with open(sys.argv[1], 'w') as f:
    json.dump(out, f, indent=2)
print(len(rooms), 'rooms', len(links), 'links')

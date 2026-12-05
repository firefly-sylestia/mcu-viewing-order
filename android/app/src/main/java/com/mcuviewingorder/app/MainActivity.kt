package com.mcuviewingorder.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.core.view.WindowCompat
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import coil.compose.AsyncImage
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject

private val Ink = Color(0xFF0B0D12)
private val Surface1 = Color(0xFF14161D)
private val Surface2 = Color(0xFF1B1E27)
private val Muted = Color(0xFF98A0AF)
private val Accent = Color(0xFFDA1E37)
private val LightBg = Color(0xFFF2F4F8)
private val LightSurface = Color(0xFFFFFFFF)
private val LightSurface2 = Color(0xFFE9EDF4)
private val LightText = Color(0xFF10141B)

data class TitleItem(
    val id: Int,
    val title: String,
    val year: Int,
    val phase: Int,
    val order: Int,
    val type: String,
    val runtime: Int,
    val tmdbId: Int,
    val description: String,
    val universe: String,
    val posterUrl: String
) {
    val meta: String get() = buildString {
        append(year.takeIf { it > 0 }?.toString() ?: "TBA")
        append("  ·  ")
        append(when (type) { "series" -> "Series"; "special" -> "Special"; "short" -> "Short"; else -> "Film" })
        if (runtime > 0) append("  ·  ${runtime / 60}h ${runtime % 60}m")
    }
}

private fun readCatalog(activity: ComponentActivity): List<TitleItem> = runCatching {
    val json = activity.assets.open("catalog.json").bufferedReader().use { it.readText() }
    val array = JSONArray(json)
    buildList {
        for (i in 0 until array.length()) {
            val o = array.getJSONObject(i)
            add(TitleItem(
                id = o.optInt("id"), title = o.optString("title", "Untitled"),
                year = o.optInt("year"), phase = o.optInt("phase"), order = o.optInt("order", o.optInt("id")),
                type = o.optString("type", "film"), runtime = o.optInt("runtime"),
                tmdbId = o.optInt("tmdbId"), description = o.optString("desc"),
                universe = o.optString("universe", "marvel"), posterUrl = o.optString("posterUrl")
            ))
        }
    }
}.getOrDefault(emptyList())

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val catalog = readCatalog(this)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
        window.setBackgroundDrawableResource(android.R.color.transparent)
        setContent { IncursionApp(catalog) }
    }
}

@Composable
private fun IncursionApp(catalog: List<TitleItem>) {
    var dark by remember { mutableStateOf(false) }
    var tab by remember { mutableStateOf("Home") }
    var universe by remember { mutableStateOf("MCU") }
    var query by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf<TitleItem?>(null) }
    val context = LocalContext.current
    SideEffect {
        (context as? Activity)?.window?.let { window ->
            WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = !dark
            WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = !dark
        }
    }
    val accent = when (universe) { "DC" -> Color(0xFF2F80ED); "X-Men" -> Color(0xFFAAAAB8); "Sony" -> Color(0xFF3B8AE6); else -> Accent }
    val bg = if (dark) Ink else LightBg
    val surface = if (dark) Surface1 else LightSurface
    val surfaceAlt = if (dark) Surface2 else LightSurface2
    val fg = if (dark) Color(0xFFF3F5FA) else LightText
    val itemsForUniverse = remember(catalog, universe) {
        catalog.filter { when (universe) {
            "DC" -> it.universe == "dc"
            "X-Men" -> it.universe == "xmen"
            "Sony" -> it.universe == "sony"
            else -> it.universe == "marvel"
        } }.sortedBy { it.order }
    }
    val visible = remember(itemsForUniverse, query) {
        if (query.isBlank()) itemsForUniverse else itemsForUniverse.filter { it.title.contains(query, true) }
    }

    BackHandler(enabled = selected != null || tab != "Home") {
        if (selected != null) selected = null else tab = "Home"
    }

    MaterialTheme(colorScheme = if (dark) darkColorScheme(
        background = bg, surface = surface, onSurface = fg, onBackground = fg,
        primary = accent, secondary = Muted
    ) else lightColorScheme(
        background = bg, surface = surface, onSurface = fg, onBackground = fg,
        primary = accent, secondary = Muted
    )) {
        Box(Modifier.fillMaxSize().background(bg)) {
            Column(Modifier.fillMaxSize()) {
                NativeHeader(
                    dark = dark, onTheme = { dark = !dark }, universe = universe,
                    onUniverse = { universe = it }, accent = accent, fg = fg,
                    surfaceAlt = surfaceAlt
                )
                AnimatedContent(targetState = selected, label = "native-page") { detail ->
                    if (detail != null) {
                        DetailScreen(detail, fg, surface, surfaceAlt, accent,
                            onBack = { selected = null },
                            onWatch = {
                                val id = detail.tmdbId
                                val type = if (detail.type == "series") "tv" else "movie"
                                if (id > 0) context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://vidfast.vc/$type/$id")))
                            })
                    } else when (tab) {
                        "Home" -> HomeScreen(visible, fg, surface, surfaceAlt, accent, onSelect = { selected = it }, onAll = { tab = "List" })
                        "List" -> ListScreen(visible, query, { query = it }, fg, surface, surfaceAlt, accent, onSelect = { selected = it })
                        "Stats" -> StatsScreen(visible, fg, surface, surfaceAlt, accent)
                        "Watch" -> WatchScreen(fg, surface, surfaceAlt, accent, context)
                        else -> ProfileScreen(fg, surface, surfaceAlt, accent, dark, onTheme = { dark = !dark }, context = context)
                    }
                }
            }
            if (selected == null) {
                FloatingNavigation(tab, fg, surface, accent, Modifier.align(Alignment.BottomCenter)) { tab = it }
            }
        }
    }
}

@Composable
@Composable
private fun NativeHeader(
    dark: Boolean, onTheme: () -> Unit, universe: String, onUniverse: (String) -> Unit,
    accent: Color, fg: Color, surfaceAlt: Color
) {
    Column(
        Modifier.fillMaxWidth().statusBarsPadding()
            .padding(start = 22.dp, end = 22.dp, top = 12.dp, bottom = 10.dp)
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("INCURSION", color = fg, fontSize = 21.sp, fontWeight = FontWeight.Black, letterSpacing = .2.sp)
                Text("YOUR CINEMATIC TIMELINE", color = Muted, fontSize = 8.sp, letterSpacing = 2.8.sp, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 7.dp))
            }
            IconButton(onClick = onTheme, modifier = Modifier.size(48.dp).clip(CircleShape).background(surfaceAlt)) {
                Icon(if (dark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode, "Toggle theme", tint = fg, modifier = Modifier.size(21.dp))
            }
        }
        Spacer(Modifier.height(24.dp))
        Row(
            Modifier.fillMaxWidth().clip(CircleShape).background(surfaceAlt).padding(5.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            listOf("MCU", "X-Men", "Sony", "DC").forEach { name ->
                val active = universe == name
                val tint = when (name) { "DC" -> Color(0xFF2F80ED); "X-Men" -> Color(0xFF8E929E); "Sony" -> Color(0xFF3B72B9); else -> Accent }
                Box(Modifier.weight(1f).height(48.dp).clip(CircleShape)
                    .background(if (active) tint else Color.Transparent)
                    .clickable { onUniverse(name) }, contentAlignment = Alignment.Center) {
                    Text(name, color = if (active) Color.White else Muted, fontSize = 13.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium)
                }
            }
        }
    }
}


@Composable
@Composable
private fun HomeScreen(
    items: List<TitleItem>, fg: Color, surface: Color, surfaceAlt: Color, accent: Color,
    onSelect: (TitleItem) -> Unit, onAll: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 22.dp, end = 22.dp, top = 22.dp, bottom = 120.dp),
        verticalArrangement = Arrangement.spacedBy(28.dp)
    ) {
        item {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(30.dp))
                    .background(Brush.linearGradient(
                        listOf(accent.copy(alpha = if (accent == Accent) .20f else .15f), surface, surface)
                    )).padding(horizontal = 24.dp, vertical = 28.dp)
            ) {
                Text("THE STORY, IN ORDER", color = accent, fontSize = 11.sp,
                    letterSpacing = 2.1.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(22.dp))
                Text("Every universe.\nOne timeline.", color = fg, fontSize = 36.sp,
                    lineHeight = 42.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-.8).sp)
                Spacer(Modifier.height(18.dp))
                Text("Explore the stories, follow the connections, and keep your place.",
                    color = Muted, fontSize = 15.sp, lineHeight = 23.sp)
                Spacer(Modifier.height(25.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Row(
                        Modifier.clip(CircleShape).background(accent).clickable(onClick = onAll)
                            .padding(horizontal = 20.dp, vertical = 15.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Explore timeline", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(12.dp))
                        Icon(Icons.Rounded.ArrowForward, null, tint = Color.White, modifier = Modifier.size(18.dp))
                    }
                    Spacer(Modifier.width(15.dp))
                    Text("${items.size} TITLES", color = Muted, fontSize = 10.sp, letterSpacing = 1.4.sp)
                }
            }
        }
        item {
            Column {
                Text("Start exploring", color = fg, fontSize = 23.sp, fontWeight = FontWeight.Bold, letterSpacing = (-.3).sp)
                Text("A few stories to begin with", color = Muted, fontSize = 13.sp,
                    modifier = Modifier.padding(top = 6.dp))
            }
        }
        items(items.take(8), key = { it.id }) { item ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(25.dp)).background(surface)
                    .clickable { onSelect(item) }.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.size(width = 76.dp, height = 116.dp).clip(RoundedCornerShape(15.dp))
                    .background(surfaceAlt), contentAlignment = Alignment.Center) {
                    if (item.posterUrl.isNotBlank()) AsyncImage(
                        model = item.posterUrl, contentDescription = item.title,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = androidx.compose.ui.layout.ContentScale.Crop
                    ) else Icon(Icons.Rounded.Movie, null, tint = Muted)
                }
                Spacer(Modifier.width(16.dp))
                Column(Modifier.weight(1f)) {
                    Text(item.title, color = fg, fontSize = 16.sp, lineHeight = 21.sp,
                        fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Spacer(Modifier.height(10.dp))
                    Text("${item.year.takeIf { it > 0 } ?: "TBA"}  ·  ${if (item.type == "series") "Series" else "Film"}",
                        color = Muted, fontSize = 12.sp)
                    if (item.phase > 0) Text("PHASE ${item.phase}", color = accent, fontSize = 11.sp,
                        letterSpacing = 1.5.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(top = 12.dp))
                }
                Icon(Icons.Rounded.ChevronRight, null, tint = Muted, modifier = Modifier.size(22.dp))
            }
        }
        item {
            Text("VIEW FULL TIMELINE  →", color = accent, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.fillMaxWidth().clickable(onClick = onAll).padding(vertical = 10.dp))
        }
    }
}


@Composable
private fun ListScreen(
    items: List<TitleItem>, query: String, onQuery: (String) -> Unit,
    fg: Color, surface: Color, surfaceAlt: Color, accent: Color, onSelect: (TitleItem) -> Unit
) {
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Text("Timeline", color = fg, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
        Text("${items.size} stories in this universe", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 3.dp, bottom = 14.dp))
        OutlinedTextField(value = query, onValueChange = onQuery, modifier = Modifier.fillMaxWidth(),
            placeholder = { Text("Search titles", color = Muted) }, leadingIcon = { Icon(Icons.Rounded.Search, null, tint = Muted) },
            trailingIcon = { if (query.isNotEmpty()) IconButton(onClick = { onQuery("") }) { Icon(Icons.Rounded.Close, null) } },
            singleLine = true, shape = CircleShape, colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = accent, unfocusedBorderColor = Color.Transparent,
                focusedContainerColor = surface, unfocusedContainerColor = surface
            ))
        LazyColumn(contentPadding = PaddingValues(top = 12.dp, bottom = 108.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(items, key = { it.id }) { item -> TitleRow(item, fg, surface, surfaceAlt, accent) { onSelect(item) } }
        }
    }
}

@Composable
@Composable
private fun TitleRow(item: TitleItem, fg: Color, surface: Color, surfaceAlt: Color, accent: Color, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(surface).clickable(onClick = onClick).padding(13.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(width = 58.dp, height = 84.dp).clip(RoundedCornerShape(11.dp))
            .background(surfaceAlt), contentAlignment = Alignment.Center) {
            if (item.posterUrl.isNotBlank()) AsyncImage(model = item.posterUrl, contentDescription = item.title,
                modifier = Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
            else Icon(Icons.Rounded.Movie, null, tint = Muted)
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(item.title, color = fg, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(7.dp))
            Text(item.meta, color = Muted, fontSize = 11.sp)
            if (item.phase > 0) Text("PHASE ${item.phase}", color = accent, fontSize = 10.sp, letterSpacing = 1.2.sp,
                fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 7.dp))
        }
        Icon(Icons.Rounded.ChevronRight, null, tint = Muted, modifier = Modifier.size(20.dp))
    }
}


@Composable
private fun DetailScreen(item: TitleItem, fg: Color, surface: Color, surfaceAlt: Color, accent: Color, onBack: () -> Unit, onWatch: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Rounded.ArrowBack, null, tint = fg) }
            Text("TITLE DETAILS", color = Muted, fontSize = 10.sp, letterSpacing = 1.7.sp, fontWeight = FontWeight.Bold)
        }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(25.dp)).background(surface).padding(22.dp)) {
            Box(Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(17.dp))
                .background(Brush.linearGradient(listOf(accent.copy(alpha = .7f), surfaceAlt, surface))),
                contentAlignment = Alignment.Center) {
                if (item.posterUrl.isNotBlank()) {
                    AsyncImage(model = item.posterUrl, contentDescription = item.title, modifier = Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                } else Icon(Icons.Rounded.Movie, null, tint = Color.White.copy(alpha = .7f), modifier = Modifier.size(54.dp))
            }
            Spacer(Modifier.height(18.dp))
            Text(item.title, color = fg, fontSize = 25.sp, lineHeight = 30.sp, fontWeight = FontWeight.ExtraBold)
            Text(item.meta, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 7.dp))
            if (item.description.isNotBlank()) Text(item.description, color = fg.copy(alpha = .82f), fontSize = 13.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 16.dp))
            Spacer(Modifier.height(18.dp))
            Button(onClick = onWatch, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor = accent), shape = CircleShape) {
                Icon(Icons.Rounded.PlayArrow, null); Spacer(Modifier.width(8.dp)); Text("Watch")
            }
        }
    }
}

@Composable
private fun StatsScreen(items: List<TitleItem>, fg: Color, surface: Color, surfaceAlt: Color, accent: Color) {
    Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Your progress", color = fg, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
        Text("Your viewing journey starts here.", color = Muted, fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard("IN TIMELINE", items.size.toString(), surface, fg, Modifier.weight(1f))
            StatCard("WATCHED", "0", surface, fg, Modifier.weight(1f))
        }
        StatCard("COMPLETION", "0%", surface, fg, Modifier.fillMaxWidth())
        Text("Your watch history will appear here as you track titles.", color = Muted, fontSize = 12.sp)
    }
}

@Composable
private fun StatCard(label: String, value: String, surface: Color, fg: Color, modifier: Modifier = Modifier) {
    Column(modifier.clip(RoundedCornerShape(20.dp)).background(surface).padding(18.dp)) {
        Text(label, color = Muted, fontSize = 9.sp, letterSpacing = 1.2.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(10.dp)); Text(value, color = fg, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
    }
}

@Composable
private fun WatchScreen(fg: Color, surface: Color, surfaceAlt: Color, accent: Color, context: android.content.Context) {
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        Text("Watch", color = fg, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
        Text("Continue your story.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp, bottom = 18.dp))
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(surface).padding(20.dp)) {
            Icon(Icons.Rounded.PlayCircle, null, tint = accent, modifier = Modifier.size(34.dp))
            Spacer(Modifier.height(12.dp))
            Text("Your next chapter", color = fg, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            Text("Choose a title from the timeline to open its player.", color = Muted, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
        }
    }
}

@Composable
private fun ProfileScreen(fg: Color, surface: Color, surfaceAlt: Color, accent: Color, dark: Boolean, onTheme: () -> Unit, context: android.content.Context) {
    Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Profile", color = fg, fontSize = 27.sp, fontWeight = FontWeight.ExtraBold)
        Text("Your Incursion space", color = Muted, fontSize = 13.sp)
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(surface).clickable(onClick = onTheme).padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(if (dark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode, null, tint = accent)
            Spacer(Modifier.width(14.dp)); Text(if (dark) "Light appearance" else "Dark appearance", color = fg, modifier = Modifier.weight(1f))
            Icon(Icons.Rounded.ChevronRight, null, tint = Muted)
        }
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(surface).clickable {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://mcu-viewing-order.vercel.app")))
        }.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Language, null, tint = accent)
            Spacer(Modifier.width(14.dp)); Text("Open Incursion on web", color = fg, modifier = Modifier.weight(1f))
            Icon(Icons.Rounded.OpenInNew, null, tint = Muted)
        }
    }
}

@Composable
@Composable
private fun FloatingNavigation(tab: String, fg: Color, surface: Color, accent: Color, modifier: Modifier = Modifier, onSelect: (String) -> Unit) {
    val tabs = listOf("Home" to Icons.Rounded.Home, "List" to Icons.Rounded.FormatListBulleted, "Stats" to Icons.Rounded.BarChart, "Watch" to Icons.Rounded.PlayCircle, "Profile" to Icons.Rounded.Person)
    Row(
        modifier.fillMaxWidth().navigationBarsPadding().padding(start = 18.dp, end = 18.dp, bottom = 10.dp)
            .clip(CircleShape).background(surface.copy(alpha = .94f)).padding(7.dp),
        horizontalArrangement = Arrangement.SpaceAround, verticalAlignment = Alignment.CenterVertically
    ) {
        tabs.forEach { (label, icon) ->
            val active = tab == label
            Column(
                Modifier.weight(1f).clip(CircleShape)
                    .background(if (active) accent else Color.Transparent)
                    .clickable { onSelect(label) }.padding(vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(icon, null, tint = if (active) Color.White else Muted, modifier = Modifier.size(21.dp))
                Spacer(Modifier.height(5.dp))
                Text(label, color = if (active) Color.White else Muted, fontSize = 10.sp,
                    fontWeight = if (active) FontWeight.Bold else FontWeight.Medium)
            }
        }
    }
}


@Composable
private fun SectionHeading(title: String, subtitle: String, fg: Color) {
    Column {
        Text(title, color = fg, fontSize = 19.sp, fontWeight = FontWeight.Bold)
        Text(subtitle, color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 3.dp))
    }
}

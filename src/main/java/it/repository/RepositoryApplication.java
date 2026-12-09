package it.repository;

import java.awt.Desktop;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class RepositoryApplication {

    private static final int PORTA_BASE = 8090;
    private static final int PORTE_PROVATE = 10;

    public static void main(String[] args) {
        // headless=false: serve per poter aprire il browser all'avvio
        System.setProperty("java.awt.headless", "false");
        String[] argomenti = args;
        boolean portaFissata = Arrays.stream(args).anyMatch(a -> a.startsWith("--server.port"));
        if (!portaFissata) {
            int scelta = -1;
            for (int p = PORTA_BASE; p < PORTA_BASE + PORTE_PROVATE; p++) {
                if (portaLibera(p)) {
                    scelta = p;
                    break;
                }
                if (repositoryInEsecuzione(p)) {
                    // l'applicazione è già aperta (stesso database): basta riaprire il browser
                    System.out.println("Repository è già in esecuzione sulla porta " + p + ": apro il browser.");
                    apriBrowser(p);
                    return;
                }
            }
            if (scelta > 0 && scelta != PORTA_BASE) {
                System.out.println("Porta " + PORTA_BASE + " occupata da un altro programma: uso la porta " + scelta + ".");
            }
            if (scelta > 0) {
                argomenti = Arrays.copyOf(args, args.length + 1);
                argomenti[args.length] = "--server.port=" + scelta;
            }
        }
        new SpringApplicationBuilder(RepositoryApplication.class).headless(false).run(argomenti);
    }

    private static boolean portaLibera(int porta) {
        try (ServerSocket s = new ServerSocket(porta, 1, InetAddress.getLoopbackAddress())) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private static boolean repositoryInEsecuzione(int porta) {
        try {
            HttpURLConnection c = (HttpURLConnection) URI.create("http://127.0.0.1:" + porta + "/api/ping").toURL().openConnection();
            c.setConnectTimeout(800);
            c.setReadTimeout(800);
            if (c.getResponseCode() != 200) {
                return false;
            }
            try (InputStream in = c.getInputStream()) {
                return "repository".equals(new String(in.readAllBytes(), StandardCharsets.UTF_8).trim());
            }
        } catch (Exception e) {
            return false;
        }
    }

    private static void apriBrowser(int porta) {
        try {
            if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(URI.create("http://localhost:" + porta));
            }
        } catch (Exception ignored) {
            // se non si apre da solo, basta collegarsi a mano
        }
    }
}

package it.repository.service;

import java.io.StringReader;
import java.io.StringWriter;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.xml.transform.stream.StreamSource;

import org.springframework.stereotype.Service;

import net.sf.saxon.s9api.Processor;
import net.sf.saxon.s9api.SaxonApiException;
import net.sf.saxon.s9api.Serializer;
import net.sf.saxon.s9api.XsltCompiler;
import net.sf.saxon.s9api.XsltExecutable;
import net.sf.saxon.s9api.XsltTransformer;

/**
 * Motore XSLT 2.0/3.0 (Saxon-HE) per HL7 Studio. Lavora solo su testo in memoria:
 * il foglio e il messaggio arrivano dal browser, il risultato torna al browser.
 */
@Service
public class XsltService {

    private static final Pattern RIGA = Pattern.compile("[Ll]ine (\\d+)");

    /** Il Processor è thread-safe e costoso da creare: uno solo per tutta l'applicazione. */
    private final Processor processor = new Processor(false);

    public String version() {
        return "Saxon " + processor.getSaxonProductVersion() + " HE (integrato)";
    }

    public String transform(String xsl, String xml) {
        try {
            XsltCompiler compiler = processor.newXsltCompiler();
            XsltExecutable executable = compiler.compile(new StreamSource(new StringReader(xsl)));
            XsltTransformer transformer = executable.load();
            transformer.setSource(new StreamSource(new StringReader(xml)));
            StringWriter out = new StringWriter();
            // con un Serializer valgono le impostazioni di <xsl:output> del foglio (method, indent, ...)
            transformer.setDestination(processor.newSerializer(out));
            transformer.transform();
            return out.toString();
        } catch (SaxonApiException e) {
            throw new XsltException(messaggio(e.getMessage()), e);
        } catch (RuntimeException e) {
            throw new XsltException(messaggio(String.valueOf(e.getMessage())), e);
        }
    }

    /** Il front-end salta alla riga dell'errore se il messaggio comincia con "riga N:". */
    private static String messaggio(String m) {
        String testo = m == null || m.isBlank() ? "Errore nella trasformazione" : m.strip();
        Matcher r = RIGA.matcher(testo);
        return r.find() ? "riga " + r.group(1) + ": " + testo : testo;
    }

    public static class XsltException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        public XsltException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}

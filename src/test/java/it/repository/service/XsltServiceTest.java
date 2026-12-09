package it.repository.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class XsltServiceTest {

    private static final String XSL_NS = "xmlns:xsl=\"http://www.w3.org/1999/XSL/Transform\"";

    private final XsltService service = new XsltService();

    @Test
    void eseguiXslt20() {
        String xsl = "<xsl:stylesheet version=\"2.0\" " + XSL_NS + "><xsl:output method=\"text\"/>"
                + "<xsl:template match=\"/\"><xsl:value-of select=\"string-join(tokenize(/a, ' +'), '|')\"/>"
                + "</xsl:template></xsl:stylesheet>";
        assertThat(service.transform(xsl, "<a>uno due  tre</a>")).isEqualTo("uno|due|tre");
    }

    @Test
    void raggruppaConForEachGroup() {
        String xsl = "<xsl:stylesheet version=\"2.0\" " + XSL_NS + "><xsl:output method=\"text\"/>"
                + "<xsl:template match=\"/\"><xsl:for-each-group select=\"/r/x\" group-by=\"@t\">"
                + "<xsl:value-of select=\"current-grouping-key()\"/>=<xsl:value-of select=\"count(current-group())\"/>;"
                + "</xsl:for-each-group></xsl:template></xsl:stylesheet>";
        assertThat(service.transform(xsl, "<r><x t=\"a\"/><x t=\"b\"/><x t=\"a\"/></r>")).isEqualTo("a=2;b=1;");
    }

    @Test
    void erroreNelFoglio() {
        String xsl = "<xsl:stylesheet version=\"2.0\" " + XSL_NS + ">\n<xsl:template match=\"/\">\n"
                + "<xsl:value-of select=\"((\"/>\n</xsl:template></xsl:stylesheet>";
        assertThatThrownBy(() -> service.transform(xsl, "<a/>"))
                .isInstanceOf(XsltService.XsltException.class)
                .hasMessageNotContaining("null");
    }

    @Test
    void versioneDelMotore() {
        assertThat(service.version()).startsWith("Saxon ").contains("HE");
    }
}
